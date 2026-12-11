import { buildPersonTokens, normalize, normalizeId } from "@eee/search";
import {
  computePositionRank,
  normalizeStudentId,
  type Person,
  type PersonAdminInput,
  type ProfilePublication,
} from "@eee/schemas";

import { newId, slugWithSuffix } from "@/lib/ids";

/** Fields derived from names and ids. Re-run whenever names change. */
export function derivePersonFields(
  p: Pick<Person, "firstName" | "lastName" | "studentId"> & { publicEmail?: string | null },
) {
  const fullName = `${p.firstName} ${p.lastName}`.replace(/\s+/g, " ").trim();
  const firstNameLower = normalize(p.firstName);
  const lastNameLower = normalize(p.lastName);
  return {
    fullName,
    firstNameLower,
    lastNameLower,
    fullNameLower: normalize(fullName),
    sortName: `${lastNameLower} ${firstNameLower}`.trim(),
    studentIdNorm: p.studentId ? normalizeId(p.studentId) : null,
    searchTokens: buildPersonTokens({
      firstName: p.firstName,
      lastName: p.lastName,
      studentId: p.studentId ?? null,
      email: p.publicEmail ?? null,
    }),
  };
}

const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

function cleanList(items: string[] | undefined, max = 50): string[] {
  if (!items) return [];
  return items
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max);
}

/** Trim and cap profile publications (shared by the admin form and self-service profile). */
export function cleanPublications(items: ProfilePublication[] | undefined): ProfilePublication[] {
  if (!items) return [];
  return items
    .map((p) => ({
      title: p.title.trim(),
      year: p.year,
      type: p.type,
      venue: p.venue?.trim() || "",
      doi: p.doi?.trim() || "",
      authors: (p.authors ?? [])
        .map((a) => a.trim())
        .filter(Boolean)
        .slice(0, 30),
      abstract: p.abstract?.trim() || "",
      tags: (p.tags ?? [])
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12),
      url: p.url?.trim() || "",
      mrslAffiliated: Boolean(p.mrslAffiliated),
      ...(p.researchAreaIds !== undefined
        ? { researchAreaIds: [...new Set(p.researchAreaIds)].slice(0, 6) }
        : {}),
    }))
    .filter((p) => p.title.length > 0)
    .slice(0, 500);
}

/** Build a complete Person document from an admin input payload. */
export function buildPersonDoc(
  input: PersonAdminInput,
  ctx: {
    now: string;
    by: string | null;
    researchAreaNames: string[];
    id?: string;
    existing?: Person;
  },
): Person {
  const id = ctx.id ?? ctx.existing?.id ?? newId();
  const studentId = blank(input.studentId ? normalizeStudentId(input.studentId) : input.studentId);
  const derived = derivePersonFields({
    firstName: input.firstName,
    lastName: input.lastName,
    studentId,
    publicEmail: blank(input.publicEmail),
  });
  const nextMentor = input.type === "alumni" ? Boolean(input.mentor) : false;
  const nextFeatured =
    input.type === "student" || input.type === "alumni" ? Boolean(input.featured) : false;
  const featuredAt = nextFeatured
    ? ctx.existing?.featured
      ? (ctx.existing.featuredAt ?? ctx.now)
      : ctx.now
    : null;
  return {
    id,
    tenantId: ctx.existing?.tenantId ?? "eee",
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
    createdBy: ctx.existing?.createdBy ?? ctx.by,
    slug: ctx.existing?.slug ?? slugWithSuffix(derived.fullName),
    type: input.type,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    ...derived,
    studentId,
    batch: blank(input.batch),
    session: blank(input.session),
    gender: input.gender ?? null,
    graduationYear: input.graduationYear ?? null,
    designation: blank(input.designation),
    currentPosition: blank(input.currentPosition),
    currentOrganization: blank(input.currentOrganization),
    researchAreaIds: input.researchAreaIds,
    researchAreaNames: ctx.researchAreaNames,
    interests: input.interests,
    headline: blank(input.headline),
    bio: blank(input.bio),
    message: blank(input.message),
    teachingExpertise:
      input.teachingExpertise !== undefined
        ? cleanList(input.teachingExpertise)
        : (ctx.existing?.teachingExpertise ?? []),
    researchPublications:
      input.researchPublications !== undefined
        ? cleanPublications(input.researchPublications)
        : (ctx.existing?.researchPublications ?? []),
    projectsAndAwards:
      input.projectsAndAwards !== undefined
        ? cleanList(input.projectsAndAwards)
        : (ctx.existing?.projectsAndAwards ?? []),
    books: input.books !== undefined ? cleanList(input.books) : (ctx.existing?.books ?? []),
    otherInfo:
      input.otherInfo !== undefined ? blank(input.otherInfo) : (ctx.existing?.otherInfo ?? null),
    photoPath: ctx.existing?.photoPath ?? null,
    cvPath: ctx.existing?.cvPath ?? null,
    links: input.links
      ? (Object.fromEntries(
          Object.entries(input.links).filter(([, v]) => typeof v === "string" && v.trim()),
        ) as Person["links"])
      : (ctx.existing?.links ?? {}),
    publicEmail: blank(input.publicEmail),
    contactEmails: (input.contactEmails ?? [])
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 3),
    contactPhones: (input.contactPhones ?? [])
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, 3),
    paperCount: ctx.existing?.paperCount ?? 0,
    projectCount: ctx.existing?.projectCount ?? 0,
    visibility: input.visibility,
    featured: nextFeatured,
    featuredAt,
    mentor: nextMentor,
    userUid: ctx.existing?.userUid ?? null,
    rank: computePositionRank({
      type: input.type,
      leadershipGroup: input.leadershipGroup ?? null,
      labRole: input.labRole ?? null,
      designation: blank(input.designation),
    }),
    leadershipGroup: input.leadershipGroup ?? null,
    labRole: input.labRole ?? null,
    staffId: blank(input.staffId),
    supervisorKey: ctx.existing?.supervisorKey ?? null,
    supervisorPersonId: ctx.existing?.supervisorPersonId ?? null,
    thesisTeam: ctx.existing?.thesisTeam ?? null,
    country: ctx.existing?.country ?? null,
    claimEmails: ctx.existing?.claimEmails ?? [],
  };
}
