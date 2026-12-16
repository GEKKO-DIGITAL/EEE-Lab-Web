/**
 * Backfill MRSL member author links (`personId`, public `slug`, `authorIds`, `profileAuthorIds`,
 * `searchTokens`) on existing papers, recalculate `paperCount`, and optionally send 1 clean
 * idempotent summary notification per active tagged member so they can add papers to their profile.
 *
 * Preview (0 writes):
 *   tsx --conditions=react-server scripts/backfill-paper-authors.ts --service-account ..\..\secrets\service-account.prod.json --exclude-author "Mohammed M. Rahman" --opt-in --notify --dry-run
 *
 * Apply:
 *   tsx --conditions=react-server scripts/backfill-paper-authors.ts --service-account ..\..\secrets\service-account.prod.json --exclude-author "Mohammed M. Rahman" --opt-in --notify --yes
 *
 * Options:
 *   --service-account <path>   Path to Firebase service account JSON
 *   --exclude-author <names>   Comma-separated author names to leave external (case-insensitive)
 *   --opt-in                   Keep newly tagged authors out of `profileAuthorIds` so they opt in via `⋮`
 *   --notify                   Send 1 idempotent direct notification per newly tagged active portal user
 *   --no-initials              Disable abbreviated-initial matching
 *   --dry-run                  Preview without modifying Firestore (default when --yes is omitted)
 *   --yes                      Commit updates to Firestore
 *
 * Safe for homepage baseline stats: never alters `createdAt` or `publishedAt`.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  COLLECTIONS,
  DEFAULT_TENANT_ID,
  isNotificationRole,
  isPaperOnAuthorProfile,
  notificationExpiresAt,
  userNotificationSchema,
  type NotificationState,
  type Paper,
  type PaperAuthor,
  type Person,
  type User,
} from "@eee/schemas";
import { buildTextTokens } from "@eee/search";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";

import { matchesAuthorName } from "../src/features/papers/doi-parser";
import { arg, hasFlag, initAdmin } from "./_admin";

type MatchKind = "strict" | "initial";

function deterministicNotificationId(dedupeKey: string): string {
  const hash = createHash("sha256").update(dedupeKey).digest("base64url").slice(0, 22);
  return `n_${hash}`;
}

function findUniqueMember(
  authorName: string,
  people: readonly Person[],
  allowInitials: boolean,
): { person: Person; kind: MatchKind } | { ambiguous: Person[] } | null {
  const strictHits = people.filter((p) => p.fullName && matchesAuthorName(authorName, p.fullName));
  if (strictHits.length === 1) return { person: strictHits[0]!, kind: "strict" };
  if (strictHits.length > 1) return { ambiguous: strictHits };

  if (!allowInitials) return null;
  const initialHits = people.filter(
    (p) => p.fullName && matchesAuthorName(authorName, p.fullName, { allowInitials: true }),
  );
  if (initialHits.length === 1) return { person: initialHits[0]!, kind: "initial" };
  if (initialHits.length > 1) return { ambiguous: initialHits };
  return null;
}

async function main() {
  const apply = hasFlag("yes") && !hasFlag("dry-run");
  const allowInitials = !hasFlag("no-initials");
  const optIn = hasFlag("opt-in");
  const sendNotify = hasFlag("notify");
  const saPath = arg("service-account");

  const excludeRaw = arg("exclude-author") ?? "";
  const excludedAuthors = new Set(
    excludeRaw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

  let firestore: Firestore;
  let project: string;
  if (saPath) {
    const absPath = resolve(process.cwd(), saPath);
    const sa = JSON.parse(readFileSync(absPath, "utf8")) as { project_id?: string };
    const app =
      getApps()[0] ??
      initializeApp({
        credential: cert(sa as Record<string, string>),
        projectId: sa.project_id,
      });
    firestore = getFirestore(app);
    firestore.settings({ ignoreUndefinedProperties: true });
    project = String(app.options.projectId ?? sa.project_id ?? "(unknown project)");
  } else {
    ({ firestore } = initAdmin());
    project =
      String(getApps()[0]?.options.projectId ?? "") ||
      process.env.FIREBASE_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      "(unknown project)";
  }

  console.info(
    `[backfill-authors] project=${project} mode=${apply ? "APPLY" : "DRY-RUN"} allowInitials=${allowInitials} optIn=${optIn} notify=${sendNotify} excluded=[${[...excludedAuthors].join(", ")}]`,
  );

  const [papersSnap, peopleSnap, usersSnap] = await Promise.all([
    firestore.collection(COLLECTIONS.papers).get(),
    firestore.collection(COLLECTIONS.people).get(),
    sendNotify ? firestore.collection(COLLECTIONS.users).get() : Promise.resolve(null),
  ]);

  const papers = papersSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Paper);
  const people = peopleSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Person);
  const peopleById = new Map(people.map((p) => [p.id, p]));

  const usersByPersonId = new Map<string, User[]>();
  if (usersSnap) {
    for (const d of usersSnap.docs) {
      const u = { uid: d.id, ...d.data() } as User;
      if (!u.personId || u.status !== "active" || !isNotificationRole(u.role)) continue;
      const list = usersByPersonId.get(u.personId) ?? [];
      list.push(u);
      usersByPersonId.set(u.personId, list);
    }
  }

  let totalAuthorSlots = 0;
  let alreadyLinked = 0;
  let slugsBackfilled = 0;
  let newlyTaggedStrict = 0;
  let newlyTaggedInitial = 0;
  let skippedExcluded = 0;
  let skippedAmbiguous = 0;
  let skippedDuplicateOnPaper = 0;

  const pairCounts = new Map<string, { count: number; kind: MatchKind }>();
  const ambiguousPairs = new Map<string, string>();
  /** Tracks newly tagged papers per personId (for summary notification). */
  const taggedPapersByPerson = new Map<string, Paper[]>();

  const updatedPapers = new Map<
    string,
    {
      paper: Paper;
      nextAuthors: PaperAuthor[];
      nextAuthorIds: string[];
      nextAuthorNames: string[];
      nextProfileAuthorIds?: string[];
      nextSearchTokens: string[];
    }
  >();

  const effectivePapers: Paper[] = [];

  for (const paper of papers) {
    const authors = Array.isArray(paper.authors) ? paper.authors : [];
    const existingLinkedIds = [
      ...new Set(
        authors.map((a) => a.personId).filter((id): id is string => !!id && peopleById.has(id)),
      ),
    ];
    const seenPersonIds = new Set<string>(existingLinkedIds);

    let changed = false;
    const newlyAddedPersonIds: string[] = [];

    const nextAuthors: PaperAuthor[] = authors.map((a, idx) => {
      totalAuthorSlots++;

      if (a.personId && peopleById.has(a.personId)) {
        alreadyLinked++;
        const person = peopleById.get(a.personId)!;
        const desiredSlug = person.visibility === "public" ? person.slug : undefined;
        if (a.slug !== desiredSlug || a.external !== false) {
          changed = true;
          if (desiredSlug && !a.slug) slugsBackfilled++;
          return {
            ...a,
            personId: person.id,
            slug: desiredSlug,
            external: false,
            order: a.order ?? idx,
          };
        }
        return a;
      }

      if (excludedAuthors.has(a.name.trim().toLowerCase())) {
        skippedExcluded++;
        return a;
      }

      const match = findUniqueMember(a.name, people, allowInitials);
      if (!match) return a;
      if ("ambiguous" in match) {
        skippedAmbiguous++;
        ambiguousPairs.set(
          a.name.trim(),
          match.ambiguous.map((p) => `${p.fullName} (${p.type})`).join(" | "),
        );
        return a;
      }

      const { person, kind } = match;
      if (seenPersonIds.has(person.id)) {
        skippedDuplicateOnPaper++;
        return a;
      }

      seenPersonIds.add(person.id);
      newlyAddedPersonIds.push(person.id);
      changed = true;
      if (kind === "strict") newlyTaggedStrict++;
      else newlyTaggedInitial++;

      const list = taggedPapersByPerson.get(person.id) ?? [];
      list.push(paper);
      taggedPapersByPerson.set(person.id, list);

      const key = `${a.name.trim()}  ==>  ${person.fullName} (${person.type}, ${person.visibility})`;
      const prev = pairCounts.get(key);
      pairCounts.set(key, { count: (prev?.count ?? 0) + 1, kind });

      return {
        personId: person.id,
        name: person.fullName,
        slug: person.visibility === "public" ? person.slug : undefined,
        order: a.order ?? idx,
        external: false,
        corresponding: !!a.corresponding,
      };
    });

    if (!changed) {
      effectivePapers.push(paper);
      continue;
    }

    const nextAuthorIds = [
      ...new Set(nextAuthors.map((a) => a.personId).filter((x): x is string => !!x)),
    ];
    const nextAuthorNames = nextAuthors.map((a) => a.name);

    // Profile visibility semantics:
    // - optIn=true: preserve existing linked authors on their profiles, while newly tagged
    //   co-authors are NOT auto-added to `profileAuthorIds` so they can opt in via My Papers `⋮`.
    // - optIn=false: include newly tagged co-authors immediately on their profiles too.
    let nextProfileAuthorIds: string[] | undefined;
    if (optIn && newlyAddedPersonIds.length > 0) {
      nextProfileAuthorIds = Array.isArray(paper.profileAuthorIds)
        ? [...paper.profileAuthorIds]
        : [...existingLinkedIds];
    } else if (Array.isArray(paper.profileAuthorIds)) {
      nextProfileAuthorIds = [...new Set([...paper.profileAuthorIds, ...newlyAddedPersonIds])];
    }

    const tags = Array.isArray(paper.tags) ? paper.tags : [];
    const nextSearchTokens = buildTextTokens(paper.title, [
      paper.venue ?? "",
      paper.quartile ? `scopus ${paper.quartile}` : "",
      paper.isiQuartile ? `isi ${paper.isiQuartile}` : "",
      ...nextAuthorNames,
      ...tags,
    ]);

    updatedPapers.set(paper.id, {
      paper,
      nextAuthors,
      nextAuthorIds,
      nextAuthorNames,
      nextProfileAuthorIds,
      nextSearchTokens,
    });

    effectivePapers.push({
      ...paper,
      authors: nextAuthors,
      authorIds: nextAuthorIds,
      authorNames: nextAuthorNames,
      ...(nextProfileAuthorIds !== undefined ? { profileAuthorIds: nextProfileAuthorIds } : {}),
      searchTokens: nextSearchTokens,
    });
  }

  // Recalculate exact `paperCount` for every person across all published papers.
  const computedPaperCounts = new Map<string, number>();
  for (const p of effectivePapers) {
    if (p.status !== "published") continue;
    for (const aid of p.authorIds ?? []) {
      if (isPaperOnAuthorProfile(p, aid)) {
        computedPaperCounts.set(aid, (computedPaperCounts.get(aid) ?? 0) + 1);
      }
    }
  }

  const personCountUpdates: Array<{ person: Person; oldCount: number; newCount: number }> = [];
  for (const person of people) {
    const oldCount = typeof person.paperCount === "number" ? person.paperCount : 0;
    const newCount = computedPaperCounts.get(person.id) ?? 0;
    if (oldCount !== newCount) {
      personCountUpdates.push({ person, oldCount, newCount });
    }
  }

  // Build 1 clean idempotent summary notification per active tagged user.
  // In --opt-in mode, also include any published papers where an author is tagged (`authorIds`)
  // but not yet on their profile (`!isPaperOnAuthorProfile`), so re-runs safely resume notifications.
  if (optIn && sendNotify) {
    for (const p of effectivePapers) {
      if (p.status !== "published") continue;
      for (const aid of p.authorIds ?? []) {
        if (!isPaperOnAuthorProfile(p, aid)) {
          const list = taggedPapersByPerson.get(aid) ?? [];
          if (!list.some((x) => x.id === p.id)) {
            list.push(p);
            taggedPapersByPerson.set(aid, list);
          }
        }
      }
    }
  }

  const plannedNotifications: Array<{
    user: User;
    person: Person;
    paperCount: number;
    title: string;
    body: string;
    href: string;
    dedupeKey: string;
  }> = [];
  const taggedWithoutAccount: Array<{ person: Person; count: number }> = [];

  if (sendNotify) {
    for (const [personId, taggedPapers] of taggedPapersByPerson) {
      const person = peopleById.get(personId);
      if (!person) continue;
      const users = usersByPersonId.get(personId) ?? [];
      if (users.length === 0) {
        taggedWithoutAccount.push({ person, count: taggedPapers.length });
        continue;
      }
      const n = taggedPapers.length;
      const firstTitle = taggedPapers[0]!.title.replace(/\s+/g, " ").trim();
      const shortFirst =
        firstTitle.length > 72 ? `${firstTitle.slice(0, 71).trimEnd()}…` : firstTitle;
      const title = n === 1 ? "You were tagged on a paper" : `You were tagged on ${n} MRSL papers`;
      const body =
        n === 1
          ? `"${shortFirst}" — open My Papers to add it to your public profile.`
          : `Including "${shortFirst}" — open My Papers to review and add them to your public profile.`;

      for (const user of users) {
        const href = user.role === "teacher" ? "/portal/teach/papers" : "/portal/papers";
        plannedNotifications.push({
          user,
          person,
          paperCount: n,
          title: title.slice(0, 120),
          body: body.slice(0, 240),
          href,
          dedupeKey: `paper.tagged:backfill:${person.id}`,
        });
      }
    }
  }

  console.info("\n--- Summary ---");
  console.info(
    JSON.stringify(
      {
        papers: papers.length,
        people: people.length,
        totalAuthorSlots,
        alreadyLinked,
        slugsBackfilled,
        newlyTaggedStrict,
        newlyTaggedInitial,
        totalNewlyTagged: newlyTaggedStrict + newlyTaggedInitial,
        papersToUpdate: updatedPapers.size,
        personPaperCountsToUpdate: personCountUpdates.length,
        notificationsToSend: plannedNotifications.length,
        taggedPeopleWithoutActiveAccount: taggedWithoutAccount.length,
        skippedExcluded,
        skippedAmbiguous,
        skippedDuplicateOnPaper,
      },
      null,
      2,
    ),
  );

  if (plannedNotifications.length > 0) {
    console.info(`\n--- Notifications (${plannedNotifications.length} active portal users) ---`);
    for (const n of plannedNotifications.sort((a, b) => b.paperCount - a.paperCount)) {
      console.info(
        `  ${n.person.fullName} (${n.user.role}): ${n.paperCount} paper(s) -> ${n.href}`,
      );
    }
  }

  if (taggedWithoutAccount.length > 0) {
    console.info(
      `\n--- Tagged members without active portal login (${taggedWithoutAccount.length}, still clickable on /papers) ---`,
    );
    for (const x of taggedWithoutAccount.sort((a, b) => b.count - a.count)) {
      console.info(`  ${x.person.fullName} (${x.person.type}): ${x.count} paper(s)`);
    }
  }

  if (!apply) {
    console.info(
      `\n[DRY-RUN] ${updatedPapers.size} papers, ${personCountUpdates.length} paperCounts, ${plannedNotifications.length} notifications. Re-run with --yes to apply.`,
    );
    return;
  }

  const now = new Date().toISOString();
  let batch = firestore.batch();
  let ops = 0;

  async function flushIfFull() {
    if (ops >= 400) {
      await batch.commit();
      batch = firestore.batch();
      ops = 0;
    }
  }

  for (const [paperId, entry] of updatedPapers) {
    const ref = firestore.collection(COLLECTIONS.papers).doc(paperId);
    const update: Record<string, unknown> = {
      authors: entry.nextAuthors,
      authorIds: entry.nextAuthorIds,
      authorNames: entry.nextAuthorNames,
      searchTokens: entry.nextSearchTokens,
      updatedAt: now,
    };
    if (entry.nextProfileAuthorIds !== undefined) {
      update.profileAuthorIds = entry.nextProfileAuthorIds;
    }
    batch.update(ref, update);
    ops++;
    await flushIfFull();
  }

  for (const u of personCountUpdates) {
    const ref = firestore.collection(COLLECTIONS.people).doc(u.person.id);
    batch.update(ref, { paperCount: u.newCount, updatedAt: now });
    ops++;
    await flushIfFull();
  }

  if (ops > 0) await batch.commit();

  // Persist idempotent direct notifications + atomic unread counters.
  let notificationsCreated = 0;
  let notificationsSkippedExisting = 0;
  for (const item of plannedNotifications) {
    const notifId = deterministicNotificationId(`direct:${item.user.uid}:${item.dedupeKey}`);
    const doc = userNotificationSchema.parse({
      id: notifId,
      tenantId: DEFAULT_TENANT_ID,
      recipientUid: item.user.uid,
      type: "paper.tagged",
      category: "paper",
      title: item.title,
      body: item.body,
      href: item.href,
      actorName: "MRSL Portal",
      dedupeKey: item.dedupeKey,
      read: false,
      readAt: null,
      createdAt: now,
      expiresAt: notificationExpiresAt(now),
    });

    const directRef = firestore.collection(COLLECTIONS.userNotifications).doc(notifId);
    const stateRef = firestore.collection(COLLECTIONS.notificationState).doc(item.user.uid);

    const created = await firestore.runTransaction(async (tx) => {
      const [existingDoc, existingState] = await Promise.all([tx.get(directRef), tx.get(stateRef)]);
      if (existingDoc.exists) return false;
      tx.set(directRef, doc);
      if (existingState.exists) {
        tx.update(stateRef, {
          directUnreadCount: FieldValue.increment(1),
          updatedAt: now,
        });
      } else {
        const initialState: NotificationState = {
          id: item.user.uid,
          tenantId: DEFAULT_TENANT_ID,
          directUnreadCount: 1,
          broadcastReadBefore: item.user.createdAt ?? now,
          readBroadcastIds: [],
          readBroadcastEntries: [],
          registeredEventIds: [],
          updatedAt: now,
        };
        tx.set(stateRef, initialState);
      }
      return true;
    });

    if (created) notificationsCreated++;
    else notificationsSkippedExisting++;
  }

  console.info(
    `\n[APPLIED] Updated ${updatedPapers.size} papers, ${personCountUpdates.length} paperCounts, created ${notificationsCreated} notifications (${notificationsSkippedExisting} already existed) in ${project}.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
