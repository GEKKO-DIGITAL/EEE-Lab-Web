import { z } from "zod";

import {
  baseDoc,
  docId,
  email,
  isoDate,
  linksSchema,
  mediumText,
  optionalStudentIdInput,
  shortText,
  slug,
  storagePath,
  yearSchema,
} from "./common";
import { mediaIdSchema } from "./media";

export const personType = z.enum(["student", "alumni", "teacher", "staff"]);
export type PersonType = z.infer<typeof personType>;

export const personGender = z.enum(["male", "female"]);
export type PersonGender = z.infer<typeof personGender>;
export const PERSON_GENDER_LABEL: Record<PersonGender, string> = {
  male: "Male",
  female: "Female",
};

export const personVisibility = z.enum(["public", "members", "hidden"]);
export type PersonVisibility = z.infer<typeof personVisibility>;

/** Where a person appears on the public Leadership page. */
export const leadershipGroup = z.enum(["advisory", "joint-director"]);
export type LeadershipGroup = z.infer<typeof leadershipGroup>;
export const LEADERSHIP_GROUP_LABEL: Record<LeadershipGroup, string> = {
  advisory: "Advisory Board",
  "joint-director": "Executive Leadership (Joint Director)",
};

/**
 * Official MRSL Advisory Board seats in precedence order (A. Advisory Board).
 * Used in the admin People editor so admins can pick the exact governance seat.
 */
export const ADVISORY_BOARD_ROLES = [
  { designation: "Honorable Vice-Chancellor", seat: "Chairman", rank: 1 },
  { designation: "Honorable Pro-Vice-Chancellor", seat: "Member", rank: 2 },
  { designation: "Honorable Treasurer", seat: "Member", rank: 3 },
  { designation: "CRP Director", seat: "Member", rank: 4 },
  { designation: "Dean, FSE", seat: "Member", rank: 5 },
  { designation: "Chairman, Department of EEE", seat: "Member", rank: 6 },
] as const;

export function matchAdvisoryBoardRole(
  designation: string | null | undefined,
): (typeof ADVISORY_BOARD_ROLES)[number] | null {
  const norm = designation?.trim().toLowerCase() ?? "";
  if (!norm) return null;
  const exact = ADVISORY_BOARD_ROLES.find((r) => r.designation.toLowerCase() === norm);
  if (exact) return exact;
  if (
    norm.includes("pro-vice-chancellor") ||
    norm.includes("pro vice-chancellor") ||
    norm.includes("pro vice chancellor")
  ) {
    return ADVISORY_BOARD_ROLES[1];
  }
  if (norm.includes("vice-chancellor") || norm.includes("vice chancellor")) {
    return ADVISORY_BOARD_ROLES[0];
  }
  if (norm.includes("treasurer")) return ADVISORY_BOARD_ROLES[2];
  if (norm.includes("crp")) return ADVISORY_BOARD_ROLES[3];
  if (norm.includes("dean")) return ADVISORY_BOARD_ROLES[4];
  if (norm.includes("chairman") || norm.includes("chair")) return ADVISORY_BOARD_ROLES[5];
  return null;
}

export function advisorySeatOf(
  designation: string | null | undefined,
  index?: number,
): "Chairman" | "Member" {
  const matched = matchAdvisoryBoardRole(designation);
  if (matched) return matched.seat;
  if (designation?.trim()) return "Member";
  return index === 0 ? "Chairman" : "Member";
}

function advisoryRankOf(designation: string | null | undefined): number {
  return matchAdvisoryBoardRole(designation)?.rank ?? 9;
}

function designationOrderOf(designation: string | null | undefined): number {
  const norm = designation?.trim().toLowerCase() ?? "";
  if (!norm) return 6;
  if (norm.includes("joint director") || norm.includes("professor emeritus")) return 0;
  if (norm.includes("associate professor")) return 2;
  if (norm.includes("assistant professor")) return 3;
  if (norm.includes("professor")) return 1;
  if (norm.includes("lecturer")) return 4;
  if (norm.includes("adjunct")) return 5;
  return 6;
}

/**
 * Derive numeric display precedence automatically from MRSL organizational position and
 * academic designation (lower appears first; ties break alphabetically by sortName):
 *   1–9:    A. Advisory Board (Vice-Chancellor -> Pro-VC -> Treasurer -> CRP -> Dean -> Chairman)
 *   10–16:  B. Executive Leadership (Joint Directors)
 *   20–166: C. Research Management & Coordination + D. Research Personnel (official role order)
 *   200–206: Faculty without a lab role (Professor Emeritus -> Professor -> Associate -> Assistant -> Lecturer)
 *   300:    Staff
 *   500:    Students & Alumni
 */
export function computePositionRank(p: {
  type: PersonType;
  leadershipGroup?: LeadershipGroup | null;
  labRole?: LabRole | null;
  designation?: string | null;
}): number {
  if (p.leadershipGroup === "advisory") return advisoryRankOf(p.designation);
  const desig = designationOrderOf(p.designation);
  if (p.leadershipGroup === "joint-director") return 10 + desig;
  if (p.labRole) {
    const idx = labRole.options.indexOf(p.labRole);
    if (idx >= 0) return 20 + idx * 10 + desig;
  }
  if (p.type === "teacher") return 200 + desig;
  if (p.type === "staff") return 300;
  return 500;
}

/**
 * MRSL positions below the Executive Leadership, from the lab's organizational structure:
 * C. Research Management and Coordination, D. Research Personnel. The Joint Directors assign
 * them from the member list; the Leadership page lists every position, filled or not.
 */
export const labRole = z.enum([
  // C. Research Management and Coordination
  "chief-research-coordinator",
  "research-coordinator",
  "publication-coordinator",
  "international-collaboration-coordinator",
  "computational-research-coordinator",
  "training-coordinator",
  "research-group-leader",
  // D. Research Personnel
  "faculty-research-member",
  "senior-research-associate",
  "research-associate",
  "junior-research-associate",
  "research-assistant",
  "student-group-leader",
  "student-researcher",
]);
export type LabRole = z.infer<typeof labRole>;

export const LAB_ROLE_LABEL: Record<LabRole, string> = {
  "chief-research-coordinator": "Chief Research Coordinator",
  "research-coordinator": "Research Coordinator",
  "publication-coordinator": "Publication and Documentation Coordinator",
  "international-collaboration-coordinator": "International Collaboration Coordinator",
  "computational-research-coordinator": "Computational Research Coordinator",
  "training-coordinator": "Training and Student Development Coordinator",
  "research-group-leader": "Research Group Leader",
  "faculty-research-member": "Faculty Research Member",
  "senior-research-associate": "Senior Research Associate",
  "research-associate": "Research Associate",
  "junior-research-associate": "Junior Research Associate",
  "research-assistant": "Research Assistant (RA) and Technical Personnel",
  "student-group-leader": "Student Research Group Leader",
  "student-researcher": "Student Researcher",
};

/** Plural headings for the Leadership page, where several people can hold one position. */
export const LAB_ROLE_PLURAL: Record<LabRole, string> = {
  "chief-research-coordinator": "Chief Research Coordinator",
  "research-coordinator": "Research Coordinators",
  "publication-coordinator": "Publication and Documentation Coordinator",
  "international-collaboration-coordinator": "International Collaboration Coordinator",
  "computational-research-coordinator": "Computational Research Coordinator",
  "training-coordinator": "Training and Student Development Coordinator",
  "research-group-leader": "Research Group Leaders",
  "faculty-research-member": "Faculty Research Members",
  "senior-research-associate": "Senior Research Associates",
  "research-associate": "Research Associates",
  "junior-research-associate": "Junior Research Associates",
  "research-assistant": "Research Assistants (RA) and Technical Personnel",
  "student-group-leader": "Student Research Group Leaders",
  "student-researcher": "Student Researchers",
};

const COORDINATION_ROLES = [
  "chief-research-coordinator",
  "research-coordinator",
  "publication-coordinator",
  "international-collaboration-coordinator",
  "computational-research-coordinator",
  "training-coordinator",
  "research-group-leader",
] as const satisfies readonly LabRole[];

const PERSONNEL_ROLES = [
  "faculty-research-member",
  "senior-research-associate",
  "research-associate",
  "junior-research-associate",
  "research-assistant",
  "student-group-leader",
  "student-researcher",
] as const satisfies readonly LabRole[];

export const LAB_ROLE_TIERS: ReadonlyArray<{
  key: "coordination" | "personnel";
  title: string;
  roles: readonly LabRole[];
}> = [
  {
    key: "coordination",
    title: "Research Management and Coordination",
    roles: COORDINATION_ROLES,
  },
  { key: "personnel", title: "Research Personnel", roles: PERSONNEL_ROLES },
];

export const teacherDesignations = [
  "Professor",
  "Associate Professor",
  "Assistant Professor",
  "Lecturer",
  "Adjunct Faculty",
  "Professor Emeritus",
  "Joint Director, MRSL",
] as const;

export const profilePublicationType = z.enum([
  "journal",
  "conference",
  "book-chapter",
  "thesis",
  "preprint",
  "patent",
  "other",
]);
export type ProfilePublicationType = z.infer<typeof profilePublicationType>;

export const PROFILE_PUBLICATION_TYPE_LABEL: Record<ProfilePublicationType, string> = {
  journal: "Journal",
  conference: "Conference",
  "book-chapter": "Book chapter",
  thesis: "Thesis",
  preprint: "Preprint",
  patent: "Patent",
  other: "Other",
};

export const profilePublicationSchema = z.object({
  title: z.string().trim().min(1, "Enter a publication title").max(400),
  year: z.coerce.number().int().min(1950).max(2100),
  type: profilePublicationType.default("journal"),
  venue: z.string().trim().max(240).optional().or(z.literal("")),
  doi: z.string().trim().max(120).optional().or(z.literal("")),
  authors: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  abstract: z.string().trim().max(5000).optional().or(z.literal("")),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Must start with https://")
    .optional()
    .or(z.literal("")),
  /** When true, this publication is also synced to the public MRSL Publications section (`/papers`). */
  mrslAffiliated: z.boolean().optional(),
});
export type ProfilePublication = z.infer<typeof profilePublicationSchema>;

const profileBioText = z.string().trim().max(50_000);
const leadershipMessageText = z.string().trim().max(10_000);
const profileListItem = z.string().trim().min(1).max(300);

/** `people/{personId}` — unified directory for students, alumni, teachers, staff. */
export const personSchema = baseDoc.extend({
  slug,
  type: personType,
  firstName: shortText,
  lastName: shortText,
  fullName: shortText,
  /** Lower-cased variants for ordering and equality filters. */
  firstNameLower: z.string(),
  lastNameLower: z.string(),
  fullNameLower: z.string(),
  /** "lastname firstname" lower-cased: the stable sort key for directories. */
  sortName: z.string(),
  studentId: z.string().trim().max(40).nullable().default(null),
  /** Normalised id (digits/letters only) for exact match lookups. */
  studentIdNorm: z.string().nullable().default(null),
  batch: z.string().trim().max(20).nullable().default(null),
  session: z.string().trim().max(20).nullable().default(null),
  gender: personGender.nullable().default(null),
  graduationYear: yearSchema.nullable().default(null),
  designation: z.string().trim().max(80).nullable().default(null),
  /** Alumni: where they are now. */
  currentPosition: z.string().trim().max(160).nullable().default(null),
  currentOrganization: z.string().trim().max(160).nullable().default(null),
  researchAreaIds: z.array(docId).default([]),
  researchAreaNames: z.array(z.string()).default([]),
  interests: z.array(z.string().trim().max(300)).max(50).default([]),
  headline: mediumText.nullable().default(null),
  bio: profileBioText.nullable().default(null),
  /** Leadership: a message to visitors, shown on the Leadership and home pages. */
  message: leadershipMessageText.nullable().default(null),
  /** Academic profile sections (Advisory Board, Joint Directors, and teachers). */
  teachingExpertise: z.array(profileListItem).max(50).optional(),
  researchPublications: z.array(profilePublicationSchema).max(500).optional(),
  projectsAndAwards: z.array(profileListItem).max(50).optional(),
  books: z.array(profileListItem).max(50).optional(),
  otherInfo: profileBioText.nullable().optional(),
  photoPath: storagePath.nullable().default(null),
  /** Uploaded CV PDF storage path (`media/person-cv/<id>.pdf`); null/omitted hides the download button. */
  cvPath: storagePath.nullable().optional(),
  links: linksSchema.default({}),
  /** Institutional email shown publicly for teachers only. */
  publicEmail: email.nullable().default(null),
  /** Extra public emails (personal / Gmail), shown beside institutional email. */
  contactEmails: z.array(email).max(3).default([]),
  /** Public phone numbers, up to three. */
  contactPhones: z.array(z.string().trim().max(32)).max(3).default([]),
  paperCount: z.number().int().min(0).default(0),
  projectCount: z.number().int().min(0).default(0),
  visibility: personVisibility.default("public"),
  /** Highlights a student or alumnus in the homepage People spotlight. */
  featured: z.boolean().optional(),
  /** ISO timestamp when this profile was last highlighted on the homepage (drives FIFO rotation). */
  featuredAt: isoDate.nullable().optional(),
  /** Alumni assigned to the Mentor category: featured in Mentors instead of Alumni. */
  mentor: z.boolean().optional(),
  /** Linked account uid, if the person has signed up. */
  userUid: z.string().nullable().default(null),
  /** Display priority for teachers (lower first). */
  rank: z.number().int().default(100),
  /** Set for Advisory Board members and Joint Directors; drives the Leadership page. */
  leadershipGroup: leadershipGroup.nullable().default(null),
  /** MRSL position in coordination or research personnel (see `labRole`). */
  labRole: labRole.nullable().default(null),
  /** University employee id, shown for the Executive Leadership (e.g. "2487"). */
  staffId: z.string().trim().max(20).nullable().default(null),
  /** Lab supervisor key (`mrz`, `dmzh`); lets pages group students by supervisor. */
  supervisorKey: z.string().trim().max(20).nullable().default(null),
  /** Linked Faculty / teacher person id for supervisor allocation (null = unassigned). */
  supervisorPersonId: docId.nullable().default(null),
  /** Thesis team number from the lab roster; members of one team share it. */
  thesisTeam: z.number().int().min(1).nullable().default(null),
  /** Alumni: country of current institution or workplace. */
  country: z.string().trim().max(60).nullable().default(null),
  /**
   * Lower-cased emails allowed to claim this profile at sign-up. Server-only:
   * never part of a public or member DTO.
   */
  claimEmails: z.array(z.string()).max(5).default([]),
  searchTokens: z.array(z.string()).default([]),
});
export type Person = z.infer<typeof personSchema>;

/** `people/{id}/private/contact` — never in a public DTO. */
export const personPrivateContactSchema = z.object({
  phone: z.string().trim().max(32).nullable().default(null),
  personalEmail: email.nullable().default(null),
  address: z.string().trim().max(300).nullable().default(null),
  emergencyContact: z.string().trim().max(160).nullable().default(null),
});
export type PersonPrivateContact = z.infer<typeof personPrivateContactSchema>;

/** Optional phone number: empty string allowed, otherwise 7–15 digits with optional +, spaces, hyphens, or parentheses. */
export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(32, "Phone number is too long")
  .refine((v) => {
    if (!v) return true;
    if (!/^\+?[\d\s()-]+$/.test(v)) return false;
    const digits = v.replace(/\D/g, "").length;
    return digits >= 7 && digits <= 15;
  }, "Enter a valid phone number (7–15 digits, e.g. +880 1712-345678)");

/** Non-empty phone entry for public contact lists. */
export const phoneEntrySchema = z
  .string()
  .trim()
  .min(7, "Enter a valid phone number")
  .max(32, "Phone number is too long")
  .refine((v) => {
    if (!/^\+?[\d\s()-]+$/.test(v)) return false;
    const digits = v.replace(/\D/g, "").length;
    return digits >= 7 && digits <= 15;
  }, "Enter a valid phone number (7–15 digits, e.g. +880 1712-345678)");

const contactEmailsList = z.array(email).max(3);
const contactPhonesList = z.array(phoneEntrySchema).max(3);

/** Fields editable by the person themself. */
export const personSelfUpdateInput = z.object({
  headline: mediumText.optional(),
  bio: profileBioText.optional(),
  message: leadershipMessageText.optional(),
  teachingExpertise: z.array(profileListItem).max(50).optional(),
  researchPublications: z.array(profilePublicationSchema).max(500).optional(),
  projectsAndAwards: z.array(profileListItem).max(50).optional(),
  books: z.array(profileListItem).max(50).optional(),
  otherInfo: profileBioText.optional(),
  interests: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  links: linksSchema.optional(),
  currentPosition: z.string().trim().max(160).optional(),
  currentOrganization: z.string().trim().max(160).optional(),
  gender: personGender.nullable().optional(),
  /** @deprecated Prefer contactPhones; kept for one release of form compat. */
  phone: optionalPhoneSchema.optional(),
  /** @deprecated Prefer contactEmails; kept for one release of form compat. */
  personalEmail: email.optional().or(z.literal("")),
  contactEmails: contactEmailsList.optional(),
  contactPhones: contactPhonesList.optional(),
  /** Undefined keeps the current photo; null removes it; string commits a new upload. */
  photoMediaId: mediaIdSchema.nullable().optional(),
  /** Undefined keeps the current CV; null removes it; string commits a new uploaded PDF. */
  cvMediaId: mediaIdSchema.nullable().optional(),
});
export type PersonSelfUpdateInput = z.infer<typeof personSelfUpdateInput>;

/** Admin create/update. */
export const personAdminInput = z.object({
  type: personType,
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  /** Default empty so server parses stay resilient; forms always send the field. */
  studentId: optionalStudentIdInput.default(""),
  batch: z.string().trim().max(20).optional().or(z.literal("")),
  session: z.string().trim().max(20).optional().or(z.literal("")),
  gender: personGender.nullable().optional(),
  graduationYear: yearSchema.optional().nullable(),
  designation: z.string().trim().max(80).optional().or(z.literal("")),
  currentPosition: z.string().trim().max(160).optional().or(z.literal("")),
  currentOrganization: z.string().trim().max(160).optional().or(z.literal("")),
  researchAreaIds: z.array(docId).max(6).default([]),
  interests: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
  headline: mediumText.optional().or(z.literal("")),
  bio: profileBioText.optional().or(z.literal("")),
  message: leadershipMessageText.optional().or(z.literal("")),
  teachingExpertise: z.array(profileListItem).max(50).optional(),
  researchPublications: z.array(profilePublicationSchema).max(500).optional(),
  projectsAndAwards: z.array(profileListItem).max(50).optional(),
  books: z.array(profileListItem).max(50).optional(),
  otherInfo: profileBioText.optional().or(z.literal("")),
  publicEmail: email.optional().or(z.literal("")),
  contactEmails: contactEmailsList.default([]),
  contactPhones: contactPhonesList.default([]),
  visibility: personVisibility.default("public"),
  featured: z.boolean().optional(),
  mentor: z.boolean().optional(),
  rank: z.coerce.number().int().min(0).max(999).default(100),
  leadershipGroup: leadershipGroup.nullable().default(null),
  labRole: labRole.nullable().default(null),
  staffId: z.string().trim().max(20).optional().or(z.literal("")),
  links: linksSchema.optional(),
  /** Undefined keeps the current photo; null removes it; string commits a new upload. */
  photoMediaId: mediaIdSchema.nullable().optional(),
  /** Undefined keeps the current CV; null removes it; string commits a new uploaded PDF. */
  cvMediaId: mediaIdSchema.nullable().optional(),
});
export type PersonAdminInput = z.infer<typeof personAdminInput>;

/** Public projection. */
export const personPublicSchema = personSchema.pick({
  id: true,
  slug: true,
  type: true,
  firstName: true,
  lastName: true,
  fullName: true,
  batch: true,
  session: true,
  gender: true,
  graduationYear: true,
  designation: true,
  currentPosition: true,
  currentOrganization: true,
  researchAreaIds: true,
  researchAreaNames: true,
  interests: true,
  headline: true,
  bio: true,
  message: true,
  teachingExpertise: true,
  researchPublications: true,
  projectsAndAwards: true,
  books: true,
  otherInfo: true,
  links: true,
  publicEmail: true,
  contactEmails: true,
  contactPhones: true,
  paperCount: true,
  projectCount: true,
  rank: true,
  featured: true,
  featuredAt: true,
  mentor: true,
  supervisorKey: true,
  supervisorPersonId: true,
  thesisTeam: true,
  country: true,
  leadershipGroup: true,
  labRole: true,
  staffId: true,
  photoPath: true,
  cvPath: true,
});
export type PersonPublic = z.infer<typeof personPublicSchema>;

/** Members see student ids; public does not. */
export type PersonMember = PersonPublic & { studentId: string | null };

/** Maximum number of students/alumni/mentors shown in the homepage People spotlight cards. */
export const STUDENT_SPOTLIGHT_LIMIT = 4;
export const ALUMNI_SPOTLIGHT_LIMIT = 5;
export const MENTOR_SPOTLIGHT_LIMIT = 5;

export function spotlightLimitFor(type: "student" | "alumni" | "mentor"): number {
  if (type === "mentor") return MENTOR_SPOTLIGHT_LIMIT;
  return type === "alumni" ? ALUMNI_SPOTLIGHT_LIMIT : STUDENT_SPOTLIGHT_LIMIT;
}

/** Whether a profile uses the academic/leadership section set (Advisory Board, Joint Directors, teachers). */
export function isAcademicProfile(p: Pick<Person, "type" | "leadershipGroup">): boolean {
  return p.type === "teacher" || p.leadershipGroup !== null;
}
