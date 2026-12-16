import "server-only";

import { buildPersonTokens, queryTokens } from "@eee/search";
import {
  COLLECTIONS,
  computePositionRank,
  labRole,
  isiQuartile,
  paperQuartile,
  profilePublicationType,
  type LabRole,
  type LeadershipGroup,
  type Page,
  type Person,
  type PersonMember,
  type PersonPrivateContact,
  type PersonPublic,
  type PersonRef,
  type PersonType,
} from "@eee/schemas";

import { CACHE_TAGS, CACHE_TTL, cachedRead, entityTag, personTypeTag } from "@/lib/cache";
import { cursorFor, getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";
import { resolveUrl } from "@/lib/storage";

export type PeopleListParams = {
  type: PersonType;
  /** When true (with `type: "alumni"`), return only alumni assigned to the Mentor category. */
  mentorOnly?: boolean;
  batch?: string | null;
  gender?: "male" | "female" | null;
  supervisor?: string | null;
  country?: string | null;
  researchAreaId?: string | null;
  q?: string | null;
  limit: number;
  cursor?: string | null;
  /** Include members-only profiles (signed-in viewers). */
  includeMembersOnly?: boolean;
};

export type SupervisorFilterOption = {
  value: string;
  label: string;
  supervisorKey: string | null;
  personId: string | null;
};

const ORDER_BY_NAME: OrderBy[] = [["sortName", "asc"]];
const ORDER_TEACHERS: OrderBy[] = [
  ["rank", "asc"],
  ["sortName", "asc"],
];

async function peopleCol() {
  const db = await getDb();
  return db.collection<Person>(COLLECTIONS.people);
}

/** Normalize array fields safely, including any legacy newline-separated string values. */
function asStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v ?? "").trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function asPublications(value: unknown): NonNullable<PersonPublic["researchPublications"]> {
  if (!Array.isArray(value)) return [];
  const out: NonNullable<PersonPublic["researchPublications"]> = [];
  for (const item of value) {
    if (
      typeof item !== "object" ||
      item === null ||
      typeof (item as { title?: unknown }).title !== "string" ||
      !(item as { title: string }).title.trim() ||
      typeof (item as { year?: unknown }).year !== "number"
    ) {
      continue;
    }
    const raw = item as Record<string, unknown>;
    const parsedType = profilePublicationType.safeParse(raw.type);
    const parsedQuartile = paperQuartile.safeParse(raw.quartile);
    const parsedIsiQuartile = isiQuartile.safeParse(raw.isiQuartile);
    const rawUrl = typeof raw.url === "string" ? raw.url.trim() : "";
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : "";
    const authors = Array.isArray(raw.authors)
      ? raw.authors.map((a) => String(a ?? "").trim()).filter(Boolean)
      : typeof raw.authors === "string" && raw.authors.trim()
        ? raw.authors
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean)
        : [];
    const tags = Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t ?? "").trim()).filter(Boolean)
      : [];
    out.push({
      title: (raw.title as string).trim(),
      year: raw.year as number,
      type: parsedType.success ? parsedType.data : "other",
      quartile: parsedQuartile.success ? parsedQuartile.data : null,
      isiQuartile: parsedIsiQuartile.success ? parsedIsiQuartile.data : null,
      venue: typeof raw.venue === "string" ? raw.venue.trim() : "",
      doi: typeof raw.doi === "string" ? raw.doi.trim() : "",
      authors,
      abstract: typeof raw.abstract === "string" ? raw.abstract.trim() : "",
      tags,
      url,
      mrslAffiliated: Boolean(raw.mrslAffiliated),
    });
  }
  return out;
}

/**
 * Fill array/object defaults missing on older Firestore docs so SSR never
 * crashes on `.map` / `.join` / Select values.
 */
/**
 * Whether `token` matches the person's *name* (not student ID / email). Public directory
 * search uses this so anonymous callers can't use the shared token index as a student-ID
 * prefix oracle; signed-in members still match on IDs.
 */
function matchesNameToken(p: Pick<Person, "firstName" | "lastName">, token: string): boolean {
  return buildPersonTokens({ firstName: p.firstName, lastName: p.lastName }).includes(token);
}

function hydratePersonDefaults(p: Person): Person {
  const knownLabRole =
    p.labRole && (labRole.options as readonly string[]).includes(p.labRole) ? p.labRole : null;
  return {
    ...p,
    researchAreaIds: p.researchAreaIds ?? [],
    researchAreaNames: p.researchAreaNames ?? [],
    interests: asStringList(p.interests),
    teachingExpertise: asStringList(p.teachingExpertise),
    researchPublications: asPublications(p.researchPublications),
    projectsAndAwards: asStringList(p.projectsAndAwards),
    books: asStringList(p.books),
    links: p.links ?? {},
    contactEmails: p.contactEmails ?? [],
    contactPhones: p.contactPhones ?? [],
    claimEmails: p.claimEmails ?? [],
    searchTokens: p.searchTokens ?? [],
    labRole: knownLabRole,
    gender: p.gender === "male" || p.gender === "female" ? p.gender : null,
    featured: Boolean(p.featured),
    featuredAt: p.featuredAt ?? null,
    mentor: p.type === "alumni" && Boolean(p.mentor),
  };
}

/** Public `/…` fixture paths and absolute URLs pass through; storage paths resolve for the browser. */
async function resolvePhotoUrl(id: string, photoPath: string | null): Promise<string | null> {
  if (!photoPath) return null;
  if (photoPath.startsWith("/") || /^https?:\/\//i.test(photoPath)) return photoPath;
  return resolveUrl(photoPath).catch((err) => {
    console.error("[people] failed to resolve photo url", { id, err });
    return null;
  });
}

async function resolveCvUrl(id: string, cvPath: string | null | undefined): Promise<string | null> {
  if (!cvPath) return null;
  if (cvPath.startsWith("/") || /^https?:\/\//i.test(cvPath)) return cvPath;
  return resolveUrl(cvPath).catch((err) => {
    console.error("[people] failed to resolve cv url", { id, err });
    return null;
  });
}

export async function toPublic(p: Person): Promise<PersonPublic> {
  const person = hydratePersonDefaults(p);
  const [photoPath, cvPath] = await Promise.all([
    resolvePhotoUrl(person.id, person.photoPath),
    resolveCvUrl(person.id, person.cvPath),
  ]);
  return {
    id: person.id,
    slug: person.slug,
    type: person.type,
    firstName: person.firstName,
    lastName: person.lastName,
    fullName: person.fullName,
    batch: person.batch,
    session: person.session,
    gender: person.gender ?? null,
    graduationYear: person.graduationYear,
    designation: person.designation,
    currentPosition: person.currentPosition,
    currentOrganization: person.currentOrganization,
    researchAreaIds: person.researchAreaIds,
    researchAreaNames: person.researchAreaNames,
    interests: person.interests,
    headline: person.headline ?? null,
    bio: person.bio ?? null,
    message: person.message ?? null,
    teachingExpertise: asStringList(person.teachingExpertise),
    researchPublications: asPublications(person.researchPublications),
    projectsAndAwards: asStringList(person.projectsAndAwards),
    books: asStringList(person.books),
    otherInfo: person.otherInfo ?? null,
    links: person.links,
    publicEmail: person.publicEmail,
    // Student/alumni personal contact details are for signed-in members only (see toMember).
    contactEmails: isStudentOrAlumni(person) ? [] : person.contactEmails,
    contactPhones: isStudentOrAlumni(person) ? [] : person.contactPhones,
    paperCount: person.paperCount,
    projectCount: person.projectCount,
    rank: person.rank,
    featured: Boolean(person.featured),
    featuredAt: person.featuredAt ?? null,
    mentor: person.type === "alumni" && Boolean(person.mentor),
    leadershipGroup: person.leadershipGroup,
    labRole: person.labRole,
    staffId: person.staffId ?? null,
    photoPath,
    cvPath,
    supervisorKey: person.supervisorKey,
    supervisorPersonId: person.supervisorPersonId ?? null,
    thesisTeam: person.thesisTeam,
    country: person.country,
  };
}

export async function toMember(p: Person): Promise<PersonMember> {
  return {
    ...(await toPublic(p)),
    studentId: p.studentId,
    contactEmails: p.contactEmails ?? [],
    contactPhones: p.contactPhones ?? [],
  };
}

const isStudentOrAlumni = (p: Pick<Person, "type">) => p.type === "student" || p.type === "alumni";

/**
 * Slim projection for directory/list API responses: everything a person card needs and
 * nothing more (no bios, messages, publication lists or contact details).
 */
export function toPersonListItem(p: PersonPublic): PersonPublic {
  return {
    ...p,
    bio: null,
    message: null,
    otherInfo: null,
    teachingExpertise: [],
    researchPublications: [],
    projectsAndAwards: [],
    books: [],
    interests: [],
    contactEmails: [],
    contactPhones: [],
    links: {},
    cvPath: null,
    thesisTeam: null,
    supervisorKey: null,
    supervisorPersonId: null,
  };
}

export function toRef(p: Person): PersonRef {
  return { personId: p.id, name: p.fullName, slug: p.slug };
}

function byGradYearDesc(
  a: Pick<Person, "graduationYear" | "batch" | "sortName" | "id">,
  b: Pick<Person, "graduationYear" | "batch" | "sortName" | "id">,
) {
  const ay = a.graduationYear ?? -1;
  const by = b.graduationYear ?? -1;
  if (ay !== by) return by - ay;
  const batchCmp = (b.batch ?? "").localeCompare(a.batch ?? "", undefined, { numeric: true });
  if (batchCmp !== 0) return batchCmp;
  return a.sortName.localeCompare(b.sortName) || a.id.localeCompare(b.id);
}

const listPeopleCached = cachedRead(
  ["people-list"],
  async (
    type: PersonType,
    mentorOnly: boolean,
    visibilityScope: "public" | "members",
    batch: string,
    gender: string,
    supervisor: string,
    country: string,
    researchAreaId: string,
    q: string,
    limit: number,
    cursor: string,
  ): Promise<Page<PersonPublic>> => {
    const col = await peopleCol();
    const genderFilter = gender === "male" || gender === "female" ? gender : null;
    const countryFilter = country.trim().toLowerCase();

    if (type === "alumni" || mentorOnly) {
      const raw = await col.query({
        where: mentorOnly ? [["mentor", "==", true]] : [["type", "==", "alumni"]],
        limit: 500,
      });
      let people = raw
        .map(hydratePersonDefaults)
        .filter(
          (p) =>
            p.type === "alumni" &&
            (mentorOnly ? Boolean(p.mentor) : !p.mentor) &&
            (visibilityScope === "members"
              ? p.visibility === "public" || p.visibility === "members"
              : p.visibility === "public"),
        );
      if (batch) people = people.filter((p) => p.batch === batch);
      if (genderFilter) people = people.filter((p) => p.gender === genderFilter);
      if (countryFilter) {
        people = people.filter((p) => (p.country?.trim().toLowerCase() ?? "") === countryFilter);
      }
      if (q.length >= 1) {
        const needle = q.toLowerCase();
        const { primary } = queryTokens(q);
        people = people.filter((p) =>
          visibilityScope === "members"
            ? p.fullName.toLowerCase().includes(needle) ||
              (p.studentId?.toLowerCase().includes(needle) ?? false) ||
              (p.country?.toLowerCase().includes(needle) ?? false) ||
              (p.currentOrganization?.toLowerCase().includes(needle) ?? false) ||
              p.searchTokens.some((t) => t.startsWith(needle))
            : p.fullName.toLowerCase().includes(needle) ||
              (p.country?.toLowerCase().includes(needle) ?? false) ||
              (p.currentOrganization?.toLowerCase().includes(needle) ?? false) ||
              matchesNameToken(p, primary),
        );
      }
      people.sort(byGradYearDesc);
      const start = cursor ? Math.max(0, people.findIndex((p) => p.id === cursor) + 1) : 0;
      const slice = people.slice(start, start + limit);
      const last = slice[slice.length - 1];
      return {
        items: await Promise.all(slice.map(toPublic)),
        nextCursor: start + slice.length < people.length && last ? last.id : null,
      };
    }

    const supervisorFilter = type === "student" ? supervisor.trim() : "";
    const matchedSupervisor = supervisorFilter
      ? ((await listStudentSupervisors()).find(
          (s) =>
            s.value === supervisorFilter ||
            s.personId === supervisorFilter ||
            s.supervisorKey === supervisorFilter,
        ) ?? {
          value: supervisorFilter,
          label: supervisorFilter,
          supervisorKey: supervisorFilter,
          personId: supervisorFilter,
        })
      : null;

    const where: Where[] = [["type", "==", type]];
    if (visibilityScope === "members") where.push(["visibility", "in", ["public", "members"]]);
    else where.push(["visibility", "==", "public"]);
    if (batch) where.push(["batch", "==", batch]);
    if (researchAreaId) where.push(["researchAreaIds", "array-contains", researchAreaId]);

    const orderBy = type === "teacher" ? ORDER_TEACHERS : ORDER_BY_NAME;
    const cursorVal = cursor || null;

    // Filter gender and supervisor in memory via bounded over-fetch so they compose
    // with every directory view without multiplying Firestore composite indexes.
    async function queryWithFilters(
      baseWhere: Where[],
      order: OrderBy[],
      initialCursor: string | null,
    ): Promise<Person[]> {
      if (!genderFilter && !matchedSupervisor) {
        return col.query(pageSpec({ where: baseWhere, orderBy: order }, limit, initialCursor));
      }
      const collected: Person[] = [];
      let cur = initialCursor;
      const batchSize = Math.min(Math.max(limit * 2, 40), 100);
      for (let round = 0; round < 6 && collected.length <= limit; round++) {
        const raw = await col.query(pageSpec({ where: baseWhere, orderBy: order }, batchSize, cur));
        for (const r of raw) {
          if (genderFilter && r.gender !== genderFilter) continue;
          if (
            matchedSupervisor &&
            !(
              (matchedSupervisor.supervisorKey !== null &&
                r.supervisorKey === matchedSupervisor.supervisorKey) ||
              (matchedSupervisor.personId !== null &&
                r.supervisorPersonId === matchedSupervisor.personId)
            )
          ) {
            continue;
          }
          collected.push(r);
          if (collected.length > limit) break;
        }
        if (raw.length <= batchSize) break;
        const lastRaw = raw[batchSize - 1];
        if (!lastRaw) break;
        cur = cursorFor(lastRaw, order);
      }
      return collected;
    }

    if (q.length >= 1) {
      const { primary, fallback } = queryTokens(q);
      // array-contains can appear once per query; search replaces the research-area filter.
      const w = where.filter(([f]) => f !== "researchAreaIds");
      let rows = await queryWithFilters(
        [...w, ["searchTokens", "array-contains", primary]],
        ORDER_BY_NAME,
        cursorVal,
      );
      if (rows.length === 0 && fallback && !cursorVal) {
        rows = await queryWithFilters(
          [...w, ["searchTokens", "array-contains", fallback]],
          ORDER_BY_NAME,
          null,
        );
      }
      // Anonymous search matches names only (the token index also holds student-ID prefixes).
      if (visibilityScope !== "members") {
        rows = rows.filter(
          (r) => matchesNameToken(r, primary) || (!!fallback && matchesNameToken(r, fallback)),
        );
      }
      const page = toPage(rows, limit, ORDER_BY_NAME);
      return { ...page, items: await Promise.all(page.items.map(toPublic)) };
    }

    const rows = await queryWithFilters(where, orderBy, cursorVal);
    const page = toPage(rows, limit, orderBy);
    return { ...page, items: await Promise.all(page.items.map(toPublic)) };
  },
  { tags: (type) => [CACHE_TAGS.people, personTypeTag(type)], revalidate: CACHE_TTL.catalog },
);

/**
 * Directory listing. One indexed query; search uses the token index on the
 * same collection so filters and search compose.
 */
export async function listPeople(params: PeopleListParams): Promise<Page<PersonPublic>> {
  return listPeopleCached(
    params.type,
    Boolean(params.mentorOnly),
    params.includeMembersOnly ? "members" : "public",
    params.batch ?? "",
    params.gender ?? "",
    params.supervisor ?? "",
    params.country ?? "",
    params.researchAreaId ?? "",
    params.q?.trim() ?? "",
    params.limit,
    params.cursor ?? "",
  );
}

/** Distinct countries for Alumni or Mentor filter dropdowns. */
export async function listAlumniCountries(opts: { mentorOnly?: boolean } = {}): Promise<string[]> {
  const rows = opts.mentorOnly ? await listMentors() : await listAllAlumni();
  return [
    ...new Set(rows.map((p) => p.country?.trim()).filter((c): c is string => Boolean(c))),
  ].sort((a, b) => a.localeCompare(b));
}

/** Supervisors available for filtering student directories (Joint Directors + active faculty). */
export async function listStudentSupervisors(): Promise<SupervisorFilterOption[]> {
  const [directors, teachers] = await Promise.all([
    listLeadership("joint-director"),
    listFeaturedTeachers(50),
  ]);
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const out: SupervisorFilterOption[] = [];

  for (const person of [...directors, ...teachers]) {
    if (seenIds.has(person.id)) continue;
    if (person.supervisorKey && seenKeys.has(person.supervisorKey)) continue;
    seenIds.add(person.id);
    if (person.supervisorKey) seenKeys.add(person.supervisorKey);
    out.push({
      value: person.supervisorKey || person.id,
      label: person.fullName,
      supervisorKey: person.supervisorKey ?? null,
      personId: person.id,
    });
  }
  return out;
}

const listLabStudentsCached = cachedRead(
  ["people-lab-students"],
  async (limit: number): Promise<PersonPublic[]> => {
    const col = await peopleCol();
    const rows = await col.query({
      where: [
        ["type", "==", "student"],
        ["visibility", "==", "public"],
      ],
      orderBy: [["sortName", "asc"]],
      limit,
    });
    return Promise.all(rows.map(toPublic));
  },
  { tags: [CACHE_TAGS.people, CACHE_TAGS.peopleStudents], revalidate: CACHE_TTL.catalog },
);

/** Every public student of the lab, newest batch first, for the supervisor-grouped view. */
export async function listLabStudents(limit = 300): Promise<PersonPublic[]> {
  return listLabStudentsCached(limit);
}

const listPublicAlumniAndMentorsCached = cachedRead(
  ["people-all-alumni"],
  async (limit: number): Promise<PersonPublic[]> => {
    const col = await peopleCol();
    const rows = await col.query({
      where: [
        ["type", "==", "alumni"],
        ["visibility", "==", "public"],
      ],
      orderBy: [["sortName", "asc"]],
      limit,
    });
    return Promise.all(rows.map(toPublic));
  },
  { tags: [CACHE_TAGS.people, CACHE_TAGS.peopleAlumni], revalidate: CACHE_TTL.catalog },
);

/** Every public alumnus (excluding alumni assigned to the Mentor category). */
export async function listAllAlumni(limit = 500): Promise<PersonPublic[]> {
  const all = await listPublicAlumniAndMentorsCached(limit);
  return all.filter((p) => !p.mentor);
}

/** Every public alumnus assigned to the Mentor category. */
export async function listMentors(limit = 500): Promise<PersonPublic[]> {
  const all = await listPublicAlumniAndMentorsCached(limit);
  return all.filter((p) => Boolean(p.mentor));
}

const listLeadershipCached = cachedRead(
  ["people-leadership"],
  async (group: LeadershipGroup): Promise<PersonPublic[]> => {
    const col = await peopleCol();
    const rows = await col.query({
      where: [
        ["leadershipGroup", "==", group],
        ["visibility", "==", "public"],
      ],
      orderBy: [["rank", "asc"]],
      limit: 50,
    });
    rows.sort(
      (a, b) =>
        computePositionRank(a) - computePositionRank(b) || a.sortName.localeCompare(b.sortName),
    );
    return Promise.all(rows.map(toPublic));
  },
  { tags: [CACHE_TAGS.people, CACHE_TAGS.peopleLeadership], revalidate: CACHE_TTL.catalog },
);

/** Public Leadership page: everyone in a group, in display order. */
export async function listLeadership(group: LeadershipGroup): Promise<PersonPublic[]> {
  return listLeadershipCached(group);
}

const listLabRoleHoldersFlatCached = cachedRead(
  ["people-lab-role-holders"],
  async (): Promise<PersonPublic[]> => {
    const col = await peopleCol();
    const rows = await col.query({
      where: [
        ["labRole", "in", [...labRole.options]],
        ["visibility", "==", "public"],
      ],
      limit: 300,
    });
    rows.sort(
      (a, b) =>
        computePositionRank(a) - computePositionRank(b) || a.sortName.localeCompare(b.sortName),
    );
    return Promise.all(rows.map(toPublic));
  },
  { tags: [CACHE_TAGS.people, CACHE_TAGS.peopleRoles], revalidate: CACHE_TTL.catalog },
);

/**
 * Public holders of MRSL coordination and personnel positions, grouped by position. Each list
 * is ordered by display rank, then name. Equality-only filters, so no composite index.
 */
export async function listLabRoleHolders(): Promise<Map<LabRole, PersonPublic[]>> {
  const rows = await listLabRoleHoldersFlatCached();
  const out = new Map<LabRole, PersonPublic[]>();
  for (const p of rows) {
    if (!p.labRole) continue;
    const list = out.get(p.labRole) ?? [];
    list.push(p);
    out.set(p.labRole, list);
  }
  return out;
}

const getPersonBySlugCached = cachedRead(
  ["people-by-slug"],
  async (slug: string): Promise<Person | null> => {
    const col = await peopleCol();
    const rows = await col.query({ where: [["slug", "==", slug]], limit: 1 });
    return rows[0] ? hydratePersonDefaults(rows[0]) : null;
  },
  { tags: (slug) => [CACHE_TAGS.people, entityTag.person(slug)], revalidate: CACHE_TTL.catalog },
);

export async function getPersonBySlug(slug: string): Promise<Person | null> {
  return getPersonBySlugCached(slug);
}

export async function getPersonById(id: string): Promise<Person | null> {
  const col = await peopleCol();
  const row = await col.get(id);
  return row ? hydratePersonDefaults(row) : null;
}

export async function getPeopleByIds(ids: string[]): Promise<Person[]> {
  if (ids.length === 0) return [];
  const col = await peopleCol();
  const unique = [...new Set(ids)];
  const out: Person[] = [];
  for (let i = 0; i < unique.length; i += 30)
    out.push(...(await col.getMany(unique.slice(i, i + 30))).map(hydratePersonDefaults));
  return out;
}

export async function getPersonByStudentId(studentIdNorm: string): Promise<Person | null> {
  const col = await peopleCol();
  const rows = await col.query({ where: [["studentIdNorm", "==", studentIdNorm]], limit: 1 });
  return rows[0] ? hydratePersonDefaults(rows[0]) : null;
}

/** Unclaimed profile that lists this (verified, lower-cased) email as allowed to claim it. */
export async function getPersonByClaimEmail(email: string): Promise<Person | null> {
  const col = await peopleCol();
  const rows = await col.query({
    where: [["claimEmails", "array-contains", email.trim().toLowerCase()]],
    limit: 2,
  });
  const free = rows.filter((r) => !r.userUid);
  return free.length === 1 ? hydratePersonDefaults(free[0]!) : null;
}

export async function getPrivateContact(personId: string): Promise<PersonPrivateContact | null> {
  const col = await peopleCol();
  const row = await col
    .sub<PersonPrivateContact & { id: string }>(personId, "private")
    .get("contact");
  if (!row) return null;
  const { id: _id, ...rest } = row;
  return rest;
}

export async function setPrivateContact(personId: string, data: PersonPrivateContact) {
  const col = await peopleCol();
  await col.sub<PersonPrivateContact & { id: string }>(personId, "private").set("contact", data);
}

export async function savePerson(person: Person) {
  const col = await peopleCol();
  await col.set(person.id, person);
}

export async function updatePerson(id: string, data: Partial<Person>) {
  const col = await peopleCol();
  const db = await getDb();
  await col.update(id, { ...data, updatedAt: db.now() });
}

/** Atomically update both the public person doc and its private contact sub-doc. */
export async function updatePersonWithPrivateContact(
  id: string,
  data: Partial<Person>,
  contact: PersonPrivateContact,
): Promise<string> {
  const db = await getDb();
  const col = db.collection<Person>(COLLECTIONS.people);
  const now = db.now();
  await db
    .batch()
    .update(col, id, { ...data, updatedAt: now })
    .set(col.sub<PersonPrivateContact & { id: string }>(id, "private"), "contact", contact)
    .commit();
  return now;
}

/**
 * Link a profile to an account. When the profile has no photo yet, the account's photo
 * (e.g. Google avatar) is copied over so public pages match the dashboard avatar.
 */
export async function linkPersonToUser(personId: string, uid: string, photoURL?: string | null) {
  const patch: Partial<Person> = { userUid: uid };
  if (photoURL) {
    const existing = await getPersonById(personId);
    if (existing && !existing.photoPath) patch.photoPath = photoURL;
  }
  await updatePerson(personId, patch);
}

export async function unlinkPersonFromUser(personId: string) {
  await updatePerson(personId, { userUid: null });
}

export async function getPersonByUserUid(uid: string): Promise<Person | null> {
  const col = await peopleCol();
  const rows = await col.query({ where: [["userUid", "==", uid]], limit: 1 });
  return rows[0] ?? null;
}

export async function deletePerson(id: string) {
  const col = await peopleCol();
  await col.delete(id);
}

const listBatchesCached = cachedRead(
  ["people-batches"],
  async (type: PersonType): Promise<string[]> => {
    const col = await peopleCol();
    const rows = await col.query({
      where: [["type", "==", type]],
      orderBy: [["batch", "desc"]],
      limit: 500,
    });
    return [...new Set(rows.map((r) => r.batch).filter((b): b is string => !!b))].sort((a, b) =>
      b.localeCompare(a, undefined, { numeric: true }),
    );
  },
  {
    tags: (type) => [CACHE_TAGS.people, CACHE_TAGS.peopleBatches, personTypeTag(type)],
    revalidate: CACHE_TTL.facets,
  },
);

/** Distinct batches for filter chips: derived from a bounded query per type. */
export async function listBatches(type: PersonType): Promise<string[]> {
  return listBatchesCached(type);
}

const listFeaturedTeachersCached = cachedRead(
  ["people-featured-teachers"],
  async (limit: number): Promise<PersonPublic[]> => {
    const col = await peopleCol();
    const rows = await col.query({
      where: [
        ["type", "==", "teacher"],
        ["visibility", "==", "public"],
      ],
      orderBy: ORDER_TEACHERS,
      limit,
    });
    rows.sort(
      (a, b) =>
        computePositionRank(a) - computePositionRank(b) || a.sortName.localeCompare(b.sortName),
    );
    return Promise.all(rows.map(toPublic));
  },
  { tags: [CACHE_TAGS.people, CACHE_TAGS.peopleTeachers], revalidate: CACHE_TTL.catalog },
);

/** Featured faculty for the landing page. */
export async function listFeaturedTeachers(limit = 6): Promise<PersonPublic[]> {
  return listFeaturedTeachersCached(limit);
}

export async function listPeopleAdmin(params: {
  type?: PersonType | "mentor" | null;
  q?: string | null;
  limit: number;
  cursor?: string | null;
}): Promise<Page<Person>> {
  const col = await peopleCol();

  if (params.type === "mentor") {
    const raw = await col.query({
      where: [["mentor", "==", true]],
      limit: 500,
    });
    let people = raw.map(hydratePersonDefaults).filter((p) => p.type === "alumni" && p.mentor);
    if (params.q && params.q.trim()) {
      const needle = params.q.trim().toLowerCase();
      people = people.filter(
        (p) =>
          p.fullName.toLowerCase().includes(needle) ||
          (p.studentId?.toLowerCase().includes(needle) ?? false) ||
          p.searchTokens.some((t) => t.startsWith(needle)),
      );
    }
    people.sort((a, b) => a.sortName.localeCompare(b.sortName) || a.id.localeCompare(b.id));
    const start = params.cursor
      ? Math.max(0, people.findIndex((p) => p.id === params.cursor) + 1)
      : 0;
    const slice = people.slice(start, start + params.limit);
    const last = slice[slice.length - 1];
    return {
      items: slice,
      nextCursor: start + slice.length < people.length && last ? last.id : null,
    };
  }

  const where: Where[] = [];
  if (params.type) where.push(["type", "==", params.type]);
  if (params.q && params.q.trim()) {
    const { primary } = queryTokens(params.q);
    where.push(["searchTokens", "array-contains", primary]);
  }

  if (params.type === "alumni") {
    const collected: Person[] = [];
    let cur = params.cursor ?? null;
    const batchSize = Math.min(Math.max(params.limit * 2, 24), 100);
    for (let round = 0; round < 5 && collected.length <= params.limit; round++) {
      const raw = await col.query(pageSpec({ where, orderBy: ORDER_BY_NAME }, batchSize, cur));
      for (const r of raw) {
        const hydrated = hydratePersonDefaults(r);
        if (!hydrated.mentor) collected.push(hydrated);
        if (collected.length > params.limit) break;
      }
      if (raw.length <= batchSize) break;
      const lastRaw = raw[batchSize - 1];
      if (!lastRaw) break;
      cur = cursorFor(lastRaw, ORDER_BY_NAME);
    }
    return toPage(collected, params.limit, ORDER_BY_NAME);
  }

  const rows = await col.query(
    pageSpec({ where, orderBy: ORDER_BY_NAME }, params.limit, params.cursor),
  );
  const page = toPage(rows, params.limit, ORDER_BY_NAME);
  return { ...page, items: page.items.map(hydratePersonDefaults) };
}

export type PortalMemberSearchHit = {
  id: string;
  fullName: string;
  slug: string;
  type: PersonType;
  mentor: boolean;
  batch: string | null;
  studentId: string | null;
  designation: string | null;
};

/**
 * Fast, single-query search across all MRSL members (Students, Alumni, Mentors,
 * Supervisors, Advisors) using the deployed `people(searchTokens, sortName)` index.
 */
export async function searchPortalMembers(q: string, limit = 8): Promise<PortalMemberSearchHit[]> {
  const trimmed = q.trim();
  const capped = Math.min(Math.max(limit, 1), 15);
  const col = await peopleCol();

  const toHit = (raw: Person): PortalMemberSearchHit => {
    const p = hydratePersonDefaults(raw);
    return {
      id: p.id,
      fullName: p.fullName,
      slug: p.slug,
      type: p.type,
      mentor: p.type === "alumni" && Boolean(p.mentor),
      batch: p.batch ?? null,
      studentId: p.studentId ?? null,
      designation: p.designation ?? null,
    };
  };

  if (!trimmed) {
    const rows = await col.query({ orderBy: ORDER_BY_NAME, limit: capped * 2 });
    return rows
      .filter((r) => r.visibility !== "hidden")
      .slice(0, capped)
      .map(toHit);
  }

  const { primary, fallback } = queryTokens(trimmed);
  let rows = await col.query({
    where: [["searchTokens", "array-contains", primary]],
    orderBy: ORDER_BY_NAME,
    limit: capped * 2,
  });
  if (rows.length === 0 && fallback) {
    rows = await col.query({
      where: [["searchTokens", "array-contains", fallback]],
      orderBy: ORDER_BY_NAME,
      limit: capped * 2,
    });
  }
  return rows
    .filter((r) => r.visibility !== "hidden")
    .slice(0, capped)
    .map(toHit);
}
