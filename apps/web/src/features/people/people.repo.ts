import "server-only";

import { queryTokens } from "@eee/search";
import {
  COLLECTIONS,
  labRole,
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

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";
import { resolveUrl } from "@/lib/storage";

export type PeopleListParams = {
  type: PersonType;
  batch?: string | null;
  researchAreaId?: string | null;
  q?: string | null;
  limit: number;
  cursor?: string | null;
  /** Include members-only profiles (signed-in viewers). */
  includeMembersOnly?: boolean;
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
    const authors = Array.isArray(raw.authors)
      ? raw.authors.map((a) => String(a ?? "").trim()).filter(Boolean)
      : typeof raw.authors === "string" && raw.authors.trim()
        ? raw.authors
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean)
        : [];
    out.push({
      ...(item as NonNullable<PersonPublic["researchPublications"]>[number]),
      authors,
    });
  }
  return out;
}

/**
 * Fill array/object defaults missing on older Firestore docs so SSR never
 * crashes on `.map` / `.join` / Select values.
 */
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

export async function toPublic(p: Person): Promise<PersonPublic> {
  const person = hydratePersonDefaults(p);
  const photoPath = await resolvePhotoUrl(person.id, person.photoPath);
  return {
    id: person.id,
    slug: person.slug,
    type: person.type,
    firstName: person.firstName,
    lastName: person.lastName,
    fullName: person.fullName,
    batch: person.batch,
    session: person.session,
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
    contactEmails: person.contactEmails,
    contactPhones: person.contactPhones,
    paperCount: person.paperCount,
    projectCount: person.projectCount,
    rank: person.rank,
    leadershipGroup: person.leadershipGroup,
    labRole: person.labRole,
    staffId: person.staffId ?? null,
    photoPath,
    supervisorKey: person.supervisorKey,
    supervisorPersonId: person.supervisorPersonId ?? null,
    thesisTeam: person.thesisTeam,
    country: person.country,
  };
}

export async function toMember(p: Person): Promise<PersonMember> {
  return { ...(await toPublic(p)), studentId: p.studentId };
}

export function toRef(p: Person): PersonRef {
  return { personId: p.id, name: p.fullName, slug: p.slug };
}

/**
 * Directory listing. One indexed query; search uses the token index on the
 * same collection so filters and search compose.
 */
export async function listPeople(params: PeopleListParams): Promise<Page<PersonPublic>> {
  const col = await peopleCol();
  const where: Where[] = [["type", "==", params.type]];
  if (params.includeMembersOnly) where.push(["visibility", "in", ["public", "members"]]);
  else where.push(["visibility", "==", "public"]);
  if (params.batch) where.push(["batch", "==", params.batch]);
  if (params.researchAreaId)
    where.push(["researchAreaIds", "array-contains", params.researchAreaId]);

  const orderBy = params.type === "teacher" ? ORDER_TEACHERS : ORDER_BY_NAME;

  if (params.q && params.q.trim().length >= 1) {
    const { primary, fallback } = queryTokens(params.q);
    // array-contains can appear once per query; search replaces the research-area filter.
    const w = where.filter(([f]) => f !== "researchAreaIds");
    let rows = await col.query(
      pageSpec(
        { where: [...w, ["searchTokens", "array-contains", primary]], orderBy: ORDER_BY_NAME },
        params.limit,
        params.cursor,
      ),
    );
    if (rows.length === 0 && fallback && !params.cursor) {
      rows = await col.query(
        pageSpec(
          { where: [...w, ["searchTokens", "array-contains", fallback]], orderBy: ORDER_BY_NAME },
          params.limit,
          null,
        ),
      );
    }
    const page = toPage(rows, params.limit, ORDER_BY_NAME);
    return { ...page, items: await Promise.all(page.items.map(toPublic)) };
  }

  const rows = await col.query(pageSpec({ where, orderBy }, params.limit, params.cursor));
  const page = toPage(rows, params.limit, orderBy);
  return { ...page, items: await Promise.all(page.items.map(toPublic)) };
}

/** Every public student of the lab, newest batch first, for the supervisor-grouped view. */
export async function listLabStudents(limit = 300): Promise<PersonPublic[]> {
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
}

/** Every public alumnus, for the by-country outcomes view. */
export async function listAllAlumni(limit = 500): Promise<PersonPublic[]> {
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
}

/** Public Leadership page: everyone in a group, in display order. */
export async function listLeadership(group: LeadershipGroup): Promise<PersonPublic[]> {
  const col = await peopleCol();
  const rows = await col.query({
    where: [
      ["leadershipGroup", "==", group],
      ["visibility", "==", "public"],
    ],
    orderBy: [["rank", "asc"]],
    limit: 50,
  });
  return Promise.all(rows.map(toPublic));
}

/**
 * Public holders of MRSL coordination and personnel positions, grouped by position. Each list
 * is ordered by display rank, then name. Equality-only filters, so no composite index.
 */
export async function listLabRoleHolders(): Promise<Map<LabRole, PersonPublic[]>> {
  const col = await peopleCol();
  const rows = await col.query({
    where: [
      ["labRole", "in", [...labRole.options]],
      ["visibility", "==", "public"],
    ],
    limit: 300,
  });
  rows.sort((a, b) => a.rank - b.rank || a.sortName.localeCompare(b.sortName));
  const out = new Map<LabRole, PersonPublic[]>();
  for (const p of rows) {
    if (!p.labRole) continue;
    const list = out.get(p.labRole) ?? [];
    list.push(await toPublic(p));
    out.set(p.labRole, list);
  }
  return out;
}

export async function getPersonBySlug(slug: string): Promise<Person | null> {
  const col = await peopleCol();
  const rows = await col.query({ where: [["slug", "==", slug]], limit: 1 });
  return rows[0] ? hydratePersonDefaults(rows[0]) : null;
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

export async function linkPersonToUser(personId: string, uid: string) {
  await updatePerson(personId, { userUid: uid });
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

/** Distinct batches for filter chips: derived from a bounded query per type. */
export async function listBatches(type: PersonType): Promise<string[]> {
  const col = await peopleCol();
  const rows = await col.query({
    where: [["type", "==", type]],
    orderBy: [["batch", "desc"]],
    limit: 500,
  });
  return [...new Set(rows.map((r) => r.batch).filter((b): b is string => !!b))].sort((a, b) =>
    b.localeCompare(a),
  );
}

/** Featured faculty for the landing page. */
export async function listFeaturedTeachers(limit = 6): Promise<PersonPublic[]> {
  const col = await peopleCol();
  const rows = await col.query({
    where: [
      ["type", "==", "teacher"],
      ["visibility", "==", "public"],
    ],
    orderBy: ORDER_TEACHERS,
    limit,
  });
  return Promise.all(rows.map(toPublic));
}

export async function listPeopleAdmin(params: {
  type?: PersonType | null;
  q?: string | null;
  limit: number;
  cursor?: string | null;
}): Promise<Page<Person>> {
  const col = await peopleCol();
  const where: Where[] = [];
  if (params.type) where.push(["type", "==", params.type]);
  if (params.q && params.q.trim()) {
    const { primary } = queryTokens(params.q);
    where.push(["searchTokens", "array-contains", primary]);
  }
  const rows = await col.query(
    pageSpec({ where, orderBy: ORDER_BY_NAME }, params.limit, params.cursor),
  );
  const page = toPage(rows, params.limit, ORDER_BY_NAME);
  return { ...page, items: page.items.map(hydratePersonDefaults) };
}
