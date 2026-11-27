import {
  COLLECTIONS,
  type Event,
  type Paper,
  type Person,
  type Project,
  type ResearchArea,
} from "@eee/schemas";
import { logger } from "firebase-functions";
import {
  onDocumentWritten,
  type Change,
  type DocumentSnapshot,
  type FirestoreEvent,
} from "firebase-functions/v2/firestore";

import { docOf } from "../lib/admin";
import { fanOutPersonRename } from "../lib/fanout";
import { syncSearchDoc, type SearchSource } from "../lib/search-sync";
import { bumpStat, transition, type StatKey } from "../lib/stats";

type WriteEvent = FirestoreEvent<Change<DocumentSnapshot> | undefined, { id: string }>;

/** Shared body for every content trigger: search index + optional stat counter. */
function contentTrigger<T extends { id: string }>(
  source: SearchSource,
  counted?: { key: StatKey | ((d: T) => StatKey | null); is: (d: T) => boolean },
) {
  return onDocumentWritten(`${source}/{id}`, async (event: WriteEvent) => {
    const before = docOf<T>(event.data?.before);
    const after = docOf<T>(event.data?.after);
    const id = event.params.id;

    await syncSearchDoc(source, after, id);

    if (counted) {
      const keyOf = (d: T | null) =>
        d ? (typeof counted.key === "function" ? counted.key(d) : counted.key) : null;
      const bKey = keyOf(before);
      const aKey = keyOf(after);
      const was = Boolean(before && bKey && counted.is(before));
      const is = Boolean(after && aKey && counted.is(after));
      if (bKey === aKey) {
        const d = transition(was, is);
        if (d !== 0 && aKey) await bumpStat(aKey, d);
      } else {
        // The bucket itself changed (e.g. student → alumni): move the count across.
        if (was && bKey) await bumpStat(bKey, -1);
        if (is && aKey) await bumpStat(aKey, 1);
      }
    }
  });
}

/** Staff profiles are listed but not part of the headline numbers. */
const PEOPLE_BUCKET: Record<Person["type"], StatKey | null> = {
  student: "students",
  alumni: "alumni",
  teacher: "teachers",
  staff: null,
};

/**
 * People: index sync, headline counters, and name fan-out. The web already
 * updates embedded names best-effort; this makes the propagation complete.
 */
export const onPersonWritten = onDocumentWritten(
  `${COLLECTIONS.people}/{id}`,
  async (event: WriteEvent) => {
    const before = docOf<Person>(event.data?.before);
    const after = docOf<Person>(event.data?.after);
    const id = event.params.id;

    await syncSearchDoc(COLLECTIONS.people, after, id);

    const bKey = before ? PEOPLE_BUCKET[before.type] : null;
    const aKey = after ? PEOPLE_BUCKET[after.type] : null;
    const was = Boolean(before && before.visibility === "public");
    const is = Boolean(after && after.visibility === "public");
    if (bKey === aKey) {
      const d = transition(was, is);
      if (d !== 0 && aKey) await bumpStat(aKey, d);
    } else {
      if (was && bKey) await bumpStat(bKey, -1);
      if (is && aKey) await bumpStat(aKey, 1);
    }

    if (before && after && (before.fullName !== after.fullName || before.slug !== after.slug)) {
      logger.info("[people] name changed, fanning out", {
        id,
        from: before.fullName,
        to: after.fullName,
      });
      await fanOutPersonRename(after);
    }
  },
);

export const onPaperWritten = contentTrigger<Paper>(COLLECTIONS.papers, {
  key: "papers",
  is: (p) => p.status === "published",
});
export const onEventWritten = contentTrigger<Event>(COLLECTIONS.events, {
  key: "events",
  is: (e) => e.status === "published",
});
export const onProjectWritten = contentTrigger<Project>(COLLECTIONS.projects, {
  key: "projects",
  is: (p) => p.status === "published",
});
export const onResearchAreaWritten = contentTrigger<ResearchArea>(COLLECTIONS.researchAreas, {
  key: "researchAreas",
  is: (r) => r.active,
});
export const onNewsWritten = contentTrigger(COLLECTIONS.news);
export const onOpportunityWritten = contentTrigger(COLLECTIONS.opportunities);
export const onAchievementWritten = contentTrigger(COLLECTIONS.achievements);
