import {
  achievementToSearchDoc,
  eventToSearchDoc,
  newsToSearchDoc,
  opportunityToSearchDoc,
  paperToSearchDoc,
  personToSearchDoc,
  projectToSearchDoc,
  researchAreaToSearchDoc,
  searchDocId,
  type SearchDocType,
} from "@eee/search";
import {
  COLLECTIONS,
  type Achievement,
  type Event,
  type News,
  type Opportunity,
  type Paper,
  type Person,
  type Project,
  type ResearchArea,
  type SearchDoc,
} from "@eee/schemas";
import { logger } from "firebase-functions";

import { db, nowIso } from "./admin";

type Projector<T> = (doc: T, now: string) => SearchDoc | null;

/** Which collection feeds which `searchDocs` type, and how to project it. */
export const SEARCH_SOURCES = {
  [COLLECTIONS.people]: { type: "person", project: personToSearchDoc as Projector<Person> },
  [COLLECTIONS.papers]: { type: "paper", project: paperToSearchDoc as Projector<Paper> },
  [COLLECTIONS.events]: { type: "event", project: eventToSearchDoc as Projector<Event> },
  [COLLECTIONS.news]: { type: "news", project: newsToSearchDoc as Projector<News> },
  [COLLECTIONS.projects]: { type: "project", project: projectToSearchDoc as Projector<Project> },
  [COLLECTIONS.researchAreas]: {
    type: "research",
    project: researchAreaToSearchDoc as Projector<ResearchArea>,
  },
  [COLLECTIONS.opportunities]: {
    type: "opportunity",
    project: opportunityToSearchDoc as Projector<Opportunity>,
  },
  [COLLECTIONS.achievements]: {
    type: "achievement",
    project: achievementToSearchDoc as Projector<Achievement>,
  },
} as const satisfies Record<string, { type: SearchDocType; project: Projector<never> }>;

export type SearchSource = keyof typeof SEARCH_SOURCES;

/**
 * Idempotent: writes the projection when the entity is searchable, otherwise
 * removes any stale entry. Safe to run on every write and on retries.
 */
export async function syncSearchDoc<T extends { id: string }>(
  source: SearchSource,
  after: T | null,
  id: string,
) {
  const { type, project } = SEARCH_SOURCES[source];
  const ref = db().collection(COLLECTIONS.searchDocs).doc(searchDocId(type, id));
  const doc = after ? (project as unknown as Projector<T>)(after, nowIso()) : null;
  if (doc) {
    const { id: _id, ...data } = doc;
    await ref.set(data);
  } else {
    await ref.delete();
  }
  logger.debug("[search] synced", { source, id, present: Boolean(doc) });
}
