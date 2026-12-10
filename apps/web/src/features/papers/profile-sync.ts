import "server-only";

import { createHash } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";

import { buildTextTokens, paperToSearchDoc } from "@eee/search";
import {
  COLLECTIONS,
  type Paper,
  type PaperAuthor,
  type PaperType,
  type Person,
  type ProfilePublication,
} from "@eee/schemas";

import { upsertSearchDoc } from "@/features/search/search.repo";
import { recountPublicStatsIfMemory } from "@/features/site/site.repo";
import { CACHE_TAGS, entityTag } from "@/lib/cache";
import { getDb } from "@/lib/db";

const ALLOWED_PAPER_TYPES = new Set<PaperType>([
  "journal",
  "conference",
  "book-chapter",
  "thesis",
  "preprint",
  "patent",
]);

export function normalizePublicationDoi(doi: string | null | undefined): string {
  if (!doi) return "";
  return doi
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim()
    .toLowerCase();
}

export function normalizePublicationTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Stable deduplication key shared across co-authors (DOI first, otherwise normalized title + year). */
export function profilePublicationKey(
  pub: Pick<ProfilePublication, "title" | "year" | "doi">,
): string {
  const doi = normalizePublicationDoi(pub.doi);
  if (doi) return `doi:${doi}`;
  return `title:${normalizePublicationTitle(pub.title)}:${pub.year}`;
}

/** Deterministic `papers/{id}` document ID for a profile-synced MRSL publication. */
export function profilePaperIdFor(pub: Pick<ProfilePublication, "title" | "year" | "doi">): string {
  const key = profilePublicationKey(pub);
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 16);
  return `mrslpub_${hash}`;
}

function normPersonName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(prof|dr|engr|md|mohd|mohammad|muhammad)\b\.?/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function authorMatchesPerson(
  authorName: string,
  person: Pick<Person, "fullName" | "lastName">,
): boolean {
  const a = normPersonName(authorName);
  const p = normPersonName(person.fullName);
  if (!a || !p) return false;
  if (a === p || a.includes(p) || p.includes(a)) return true;
  const last = normPersonName(person.lastName);
  return Boolean(last.length >= 4 && a.endsWith(last));
}

function mapPaperType(type: ProfilePublication["type"]): PaperType {
  return ALLOWED_PAPER_TYPES.has(type as PaperType) ? (type as PaperType) : "journal";
}

function mergeAuthors(
  pub: ProfilePublication,
  person: Pick<Person, "id" | "fullName" | "lastName" | "slug">,
  existing?: Paper | null,
): { authors: PaperAuthor[]; authorIds: string[]; authorNames: string[] } {
  const existingByName = new Map<string, PaperAuthor>();
  for (const a of existing?.authors ?? []) {
    if (a.personId) existingByName.set(normPersonName(a.name), a);
  }

  const rawNames = (pub.authors ?? [])
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, 30);
  const baseNames = rawNames.length > 0 ? rawNames : [person.fullName];

  let linkedSelf = false;
  const authors: PaperAuthor[] = baseNames.map((name, order) => {
    const matchedExisting = existingByName.get(normPersonName(name));
    if (!linkedSelf && authorMatchesPerson(name, person)) {
      linkedSelf = true;
      return {
        personId: person.id,
        name,
        slug: person.slug,
        order,
        external: false,
        corresponding: matchedExisting?.corresponding ?? false,
      };
    }
    if (matchedExisting?.personId) {
      return {
        personId: matchedExisting.personId,
        name,
        slug: matchedExisting.slug,
        order,
        external: false,
        corresponding: matchedExisting.corresponding,
      };
    }
    return {
      name,
      order,
      external: true,
      corresponding: false,
    };
  });

  const authorIds = new Set<string>(existing?.authorIds ?? []);
  authorIds.add(person.id);
  for (const a of authors) {
    if (a.personId) authorIds.add(a.personId);
  }

  return {
    authors,
    authorIds: [...authorIds],
    authorNames: authors.map((a) => a.name),
  };
}

function normList(items: readonly string[] | undefined): string[] {
  return (items ?? []).map((s) => s.trim()).filter(Boolean);
}

function listsEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function hasSyncedFieldsChanged(
  prev: ProfilePublication | undefined,
  next: ProfilePublication,
): boolean {
  if (!prev) return true;
  if (prev.title.trim() !== next.title.trim()) return true;
  if (prev.year !== next.year) return true;
  if (mapPaperType(prev.type) !== mapPaperType(next.type)) return true;
  if ((prev.venue?.trim() || "") !== (next.venue?.trim() || "")) return true;
  if (normalizePublicationDoi(prev.doi) !== normalizePublicationDoi(next.doi)) return true;
  if ((prev.abstract?.trim() || "") !== (next.abstract?.trim() || "")) return true;
  if ((prev.url?.trim() || "") !== (next.url?.trim() || "")) return true;
  if (!listsEqual(normList(prev.authors), normList(next.authors))) return true;
  if (!listsEqual(normList(prev.tags), normList(next.tags))) return true;
  return false;
}

/**
 * Sync `mrslAffiliated: true` items from a person's `researchPublications` into the
 * public `papers` collection (MRSL Publications section `/papers`), and unlink/remove
 * previously synced items when unchecked or deleted.
 */
export async function syncProfileMrslPublications(opts: {
  person: Pick<Person, "id" | "fullName" | "lastName" | "slug">;
  previous: readonly ProfilePublication[];
  next: readonly ProfilePublication[];
  actorUid: string;
}): Promise<{ synced: number; removed: number }> {
  const { person, previous, next, actorUid } = opts;
  const prevMrsl = new Map<string, ProfilePublication>();
  for (const p of previous) {
    if (p.mrslAffiliated) prevMrsl.set(profilePaperIdFor(p), p);
  }

  const nextMrsl = new Map<string, ProfilePublication>();
  for (const p of next) {
    if (p.mrslAffiliated) nextMrsl.set(profilePaperIdFor(p), p);
  }

  const toRemoveIds = [...prevMrsl.keys()].filter((id) => !nextMrsl.has(id));
  const toUpsertEntries = [...nextMrsl.entries()].filter(([id, pub]) =>
    hasSyncedFieldsChanged(prevMrsl.get(id), pub),
  );

  if (toRemoveIds.length === 0 && toUpsertEntries.length === 0) {
    return { synced: 0, removed: 0 };
  }

  const db = await getDb();
  const papersCol = db.collection<Paper>(COLLECTIONS.papers);
  const now = db.now();

  const allIds = [...new Set([...toUpsertEntries.map(([id]) => id), ...toRemoveIds])];
  const existingDocs = await papersCol.getMany(allIds);
  const existingById = new Map(existingDocs.map((d) => [d.id, d]));

  let synced = 0;
  let removed = 0;
  const touchedIds: string[] = [];

  for (const [id, pub] of toUpsertEntries) {
    const existing = existingById.get(id) ?? null;
    const cleanTitle = pub.title.trim().slice(0, 300);
    if (cleanTitle.length < 3) continue;

    const cleanDoi = normalizePublicationDoi(pub.doi);
    const rawUrl = pub.url?.trim() || "";
    const externalUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : cleanDoi
        ? `https://doi.org/${encodeURI(cleanDoi)}`
        : null;
    const { authors, authorIds, authorNames } = mergeAuthors(pub, person, existing);
    const tags = (pub.tags ?? [])
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 12);
    const venue = pub.venue?.trim().slice(0, 200) || null;
    const abstract = pub.abstract?.trim() || null;

    const paperDoc: Paper = {
      id,
      tenantId: existing?.tenantId ?? "eee",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      createdBy: existing?.createdBy ?? actorUid,
      title: cleanTitle,
      titleLower: cleanTitle.toLowerCase(),
      abstract: abstract ?? existing?.abstract ?? null,
      year: pub.year,
      venue: venue ?? existing?.venue ?? null,
      type: mapPaperType(pub.type),
      doi: cleanDoi || existing?.doi || null,
      externalUrl: externalUrl ?? existing?.externalUrl ?? null,
      pdfPath: existing?.pdfPath ?? null,
      authors,
      authorIds,
      authorNames,
      researchAreaIds: existing?.researchAreaIds ?? [],
      tags: tags.length > 0 ? tags : (existing?.tags ?? []),
      status: "published",
      featured: existing?.featured ?? false,
      mrslAffiliated: true,
      profileSourceKey: profilePublicationKey(pub),
      citationCount: existing?.citationCount ?? null,
      publishedAt: existing?.publishedAt ?? now,
      searchTokens: buildTextTokens(cleanTitle, [venue ?? "", ...authorNames, ...tags]),
    };

    await papersCol.set(id, paperDoc);
    await upsertSearchDoc(paperToSearchDoc(paperDoc, now), `paper_${id}`);
    touchedIds.push(id);
    synced++;
  }

  for (const id of toRemoveIds) {
    const existing = existingById.get(id);
    if (!existing || !existing.profileSourceKey) continue;
    const remainingIds = existing.authorIds.filter((aid) => aid !== person.id);
    if (remainingIds.length === 0) {
      await papersCol.delete(id);
      await upsertSearchDoc(null, `paper_${id}`);
    } else {
      const updatedAuthors = existing.authors.map((a) =>
        a.personId === person.id
          ? { ...a, personId: undefined, slug: undefined, external: true }
          : a,
      );
      await papersCol.update(id, {
        authorIds: remainingIds,
        authors: updatedAuthors,
        updatedAt: now,
      });
    }
    touchedIds.push(id);
    removed++;
  }

  if (synced > 0 || removed > 0) {
    await recountPublicStatsIfMemory();
    revalidateTag(CACHE_TAGS.papers);
    revalidateTag(CACHE_TAGS.papersList);
    revalidateTag(CACHE_TAGS.papersRecent);
    revalidateTag(CACHE_TAGS.papersFeatured);
    revalidateTag(CACHE_TAGS.papersYears);
    revalidateTag(CACHE_TAGS.stats);
    revalidateTag(entityTag.papersByAuthor(person.id));
    for (const id of touchedIds) revalidateTag(entityTag.paper(id));
    revalidatePath("/papers");
    revalidatePath("/");
    revalidatePath(`/people/${person.slug}`);
  }

  return { synced, removed };
}
