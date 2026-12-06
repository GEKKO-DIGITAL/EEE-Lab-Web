import type { Person } from "@eee/schemas";
import { ALUMNI_ABROAD, RUNNING_MEMBERS, type Supervisor } from "./roster";
import { derivePersonFields } from "@/lib/domain/person";
import { slugify } from "@/lib/ids";

export const SUPERVISORS: Record<
  Supervisor,
  { key: string; firstName: string; lastName: string; rank: number }
> = {
  DMZH: { key: "dmzh", firstName: "Dr. Md. Zahid", lastName: "Hasan", rank: 1 },
  MRZ: { key: "mrz", firstName: "Md.", lastName: "Rasheduzzaman", rank: 2 },
};

/** Split "Md. Abdullah Al Muntasir" into first / last: the last word is the family name. */
export function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().replace(/\s+/g, " ").split(" ");
  if (parts.length === 1) return { firstName: parts[0]!, lastName: parts[0]! };
  return { lastName: parts.pop()!, firstName: parts.join(" ") };
}

/** Stable id so re-running the import updates in place instead of duplicating. */
export function memberId(fullName: string): string {
  return `mrsl-${slugify(fullName, 60)}`;
}

type EmailMap = Record<string, string>;

function base(
  fullName: string,
  now: string,
  emails: EmailMap,
): Pick<
  Person,
  | "id"
  | "tenantId"
  | "createdAt"
  | "updatedAt"
  | "createdBy"
  | "slug"
  | "firstName"
  | "lastName"
  | "claimEmails"
> &
  ReturnType<typeof derivePersonFields> {
  const { firstName, lastName } = splitName(fullName);
  const id = memberId(fullName);
  const email = emails[slugify(fullName, 60)]?.trim().toLowerCase();
  return {
    id,
    tenantId: "eee",
    createdAt: now,
    updatedAt: now,
    createdBy: null,
    slug: slugify(fullName, 72),
    firstName,
    lastName,
    claimEmails: email ? [email] : [],
    ...derivePersonFields({ firstName, lastName, studentId: null }),
  };
}

const EMPTY = {
  session: null,
  graduationYear: null,
  designation: null,
  currentPosition: null,
  currentOrganization: null,
  researchAreaIds: [],
  researchAreaNames: [],
  interests: [],
  headline: null,
  bio: null,
  photoPath: null,
  links: {},
  publicEmail: null,
  paperCount: 0,
  projectCount: 0,
  visibility: "public" as const,
  userUid: null,
  rank: 100,
  supervisorKey: null,
  thesisTeam: null,
  country: null,
  studentId: null,
  batch: null,
};

/**
 * Build every MRSL profile (supervisors, running students, alumni abroad).
 * `emails` maps profile slug → personal email; it only feeds `claimEmails`.
 */
export function buildMrslPeople(now: string, emails: EmailMap = {}): Person[] {
  const out: Person[] = [];

  for (const s of Object.values(SUPERVISORS)) {
    const full = `${s.firstName} ${s.lastName}`;
    out.push({
      ...EMPTY,
      ...base(full, now, emails),
      type: "teacher",
      designation: "Joint Director, MRSL",
      rank: s.rank,
      supervisorKey: s.key,
    });
  }

  for (const m of RUNNING_MEMBERS) {
    const b = base(m.name, now, emails);
    out.push({
      ...EMPTY,
      ...b,
      type: "student",
      batch: m.batch,
      supervisorKey: SUPERVISORS[m.supervisor].key,
      thesisTeam: m.team,
    });
  }

  for (const a of ALUMNI_ABROAD) {
    const b = base(a.name, now, emails);
    const derived = derivePersonFields({
      firstName: b.firstName,
      lastName: b.lastName,
      studentId: a.studentId,
    });
    out.push({
      ...EMPTY,
      ...b,
      ...derived,
      type: "alumni",
      studentId: a.studentId,
      graduationYear: a.year,
      currentPosition: `${a.degree} · ${a.scholarship}`,
      currentOrganization: a.university,
      country: a.country,
    });
  }
  return out;
}
