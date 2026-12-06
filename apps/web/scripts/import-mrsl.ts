/**
 * Import the MRSL roster (supervisors, running students, alumni abroad) as directory profiles.
 *
 *   pnpm --filter @eee/web import:mrsl --dry-run
 *   pnpm --filter @eee/web import:mrsl --yes
 *
 * Personal emails are read from the git-ignored `info/member-emails.private.json` and stored
 * only in each profile's server-only `claimEmails` (so the member can claim it at sign-up) and
 * private contact record. They never reach a public page. Idempotent: ids are stable.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { COLLECTIONS } from "@eee/schemas";
import { personToSearchDoc } from "@eee/search";

import { buildMrslPeople, SEAT_IDS } from "../src/lib/mrsl/build-members";
import { arg, hasFlag, initAdmin, requireConfirm } from "./_admin";

async function main() {
  const emailFile = resolve(arg("emails") ?? "../../info/member-emails.private.json");
  const emails: Record<string, string> = existsSync(emailFile)
    ? JSON.parse(readFileSync(emailFile, "utf8"))
    : {};
  const now = new Date().toISOString();
  const people = buildMrslPeople(now, emails);

  const byType = people.reduce<Record<string, number>>((m, p) => {
    m[p.type] = (m[p.type] ?? 0) + 1;
    return m;
  }, {});
  console.table({ ...byType, withClaimEmail: people.filter((p) => p.claimEmails.length).length });
  if (hasFlag("dry-run")) return;

  requireConfirm(
    "About to upsert MRSL profiles in Firestore. Existing profiles with the same id keep their account link.",
  );
  const { firestore } = initAdmin();
  const { FirestoreDb } = await import("../src/lib/db/firestore");
  const db = new FirestoreDb(firestore);
  const col = db.collection<(typeof people)[number]>(COLLECTIONS.people);

  for (const p of people) {
    const existing = await col.get(p.id);
    // Never clobber what people or admins have edited since: an existing profile only gets
    // its roster-owned fields refreshed, and an Advisory Board seat is left entirely alone.
    if (existing && SEAT_IDS.has(p.id)) continue;
    const doc = existing
      ? {
          ...existing,
          batch: p.batch ?? existing.batch,
          supervisorKey: p.supervisorKey,
          thesisTeam: p.thesisTeam,
          country: p.country ?? existing.country,
          claimEmails: p.claimEmails.length ? p.claimEmails : existing.claimEmails,
          updatedAt: now,
        }
      : p;
    await col.set(p.id, doc);
    const sd = personToSearchDoc(doc, now);
    if (sd) await db.collection(COLLECTIONS.searchDocs).set(sd.id, sd);
    const email = p.claimEmails[0];
    const contacts = col.sub<Record<string, unknown> & { id: string }>(p.id, "private");
    if (email && !(await contacts.get("contact"))) {
      await contacts.set("contact", {
        phone: null,
        personalEmail: email,
        address: null,
        emergencyContact: null,
      });
    }
  }
  console.info(`[import-mrsl] wrote ${people.length} profiles`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
