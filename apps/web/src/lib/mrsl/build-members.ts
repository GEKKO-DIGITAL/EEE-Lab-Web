import type { Person } from "@eee/schemas";
import { ALUMNI_ABROAD, RUNNING_MEMBERS, type Supervisor } from "./roster";
import { derivePersonFields } from "@/lib/domain/person";
import { slugify } from "@/lib/ids";

/**
 * Details come from each Joint Director's public IIUC faculty page. They only seed a new profile:
 * once a profile exists, the person or an admin edits it from the dashboard and the importer
 * leaves these fields alone.
 */
export const SUPERVISORS: Record<
  Supervisor,
  {
    key: string;
    firstName: string;
    lastName: string;
    rank: number;
    /** IIUC employee id, shown on the Leadership page. */
    staffId: string;
    headline: string;
    photo: string;
    bio: string;
    links: Person["links"];
  }
> = {
  DMZH: {
    key: "dmzh",
    firstName: "Dr. Md. Zahid",
    lastName: "Hasan",
    rank: 1,
    staffId: "2487",
    headline: "Associate Professor, Dept. of EEE, IIUC",
    photo: "/people/zahid-hasan.jpg",
    bio: "Qualifications: B.Sc. (Hons) Physics, RU; M.Sc. Physics, RU; M.Phil, CUET; Ph.D., University of Yamanashi, Kofu, Japan.",
    links: {
      scholar: "https://scholar.google.com/citations?hl=en&user=cW89u-IAAAAJ",
      orcid: "https://orcid.org/0000-0001-8616-1830",
      researchgate: "https://www.researchgate.net/profile/Md-Hasan-217",
      scopus: "https://www.scopus.com/authid/detail.uri?authorId=57219198705",
      webofscience: "https://publons.com/researcher/4184217/md-zahid-hasan/",
    },
  },
  MRZ: {
    key: "mrz",
    firstName: "Md.",
    lastName: "Rasheduzzaman",
    rank: 2,
    staffId: "2486",
    headline: "Associate Professor, Dept. of EEE, IIUC",
    photo: "/people/rasheduzzaman.jpg",
    bio: "Qualifications: B.Sc. (Hons) Applied Physics & Electronic Engineering, Rajshahi University; M.Sc. Applied Physics & Electronic Engineering, Rajshahi University.",
    links: {
      scholar: "https://scholar.google.com/citations?hl=en&user=Cm-RNp0AAAAJ",
      orcid: "https://orcid.org/0009-0007-6389-0599",
      researchgate: "https://www.researchgate.net/profile/Md-Rasheduzzaman-9",
      scopus: "https://www.scopus.com/authid/detail.uri?authorId=57204094929",
    },
  },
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
  message: null,
  photoPath: null,
  links: {},
  publicEmail: null,
  contactEmails: [] as string[],
  contactPhones: [] as string[],
  paperCount: 0,
  projectCount: 0,
  visibility: "public" as const,
  userUid: null,
  rank: 100,
  leadershipGroup: null,
  labRole: null,
  staffId: null,
  supervisorKey: null,
  supervisorPersonId: null,
  thesisTeam: null,
  country: null,
  studentId: null,
  batch: null,
};

/**
 * Advisory Board seats from the lab's brief. Names are not known yet, so each seat is created
 * hidden with the seat title as a stand-in: an admin edits the name and sets it to public.
 * `buildMrslPeople` marks these `placeholder` so the importer never overwrites an admin's edit.
 */
export const ADVISORY_SEATS: ReadonlyArray<{
  id: string;
  designation: string;
  /** Set once the holder is confirmed; a seat without a name stays hidden. */
  holder?: {
    firstName: string;
    lastName: string;
    title?: string;
    photo?: string;
    headline?: string;
    website?: string;
  };
}> = [
  {
    id: "mrsl-board-vc",
    designation: "Vice-Chancellor",
    holder: {
      title: "Prof. Dr.",
      firstName: "Mohammad Ali",
      lastName: "Azadi",
      photo: "/people/vice-chancellor.jpg",
    },
  },
  {
    id: "mrsl-board-pro-vc",
    designation: "Pro-Vice-Chancellor",
    holder: {
      title: "Prof. Dr.",
      firstName: "Mohammad Hasmat",
      lastName: "Ali",
      photo: "/people/pro-vice-chancellor.jpg",
    },
  },
  {
    id: "mrsl-board-treasurer",
    designation: "Treasurer",
    holder: {
      title: "Prof. Dr.",
      firstName: "Muhammad Mahbubur",
      lastName: "Rahman",
      photo: "/people/treasurer.jpg",
    },
  },
  { id: "mrsl-board-crp-director", designation: "Director, CRP" },
  {
    id: "mrsl-board-dean",
    designation: "Dean, Faculty of Science and Engineering",
    holder: {
      title: "Prof. Engr.",
      firstName: "Md. Razu",
      lastName: "Ahmed",
      photo: "/people/dean-fse.jpg",
      headline: "Chairman, Dept. of Computer and Communication Engineering, IIUC",
      website: "https://www.iiuc.ac.bd/web/fse",
    },
  },
  {
    id: "mrsl-board-chairman",
    designation: "Chairman, Dept. of EEE",
    holder: {
      title: "Engr.",
      firstName: "Sk. Md. Golam",
      lastName: "Mostafa",
      photo: "/people/golam-mostafa.jpg",
    },
  },
];

export const SEAT_IDS: ReadonlySet<string> = new Set(ADVISORY_SEATS.map((s) => s.id));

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
      leadershipGroup: "joint-director",
      rank: s.rank,
      staffId: s.staffId,
      supervisorKey: s.key,
      headline: s.headline,
      photoPath: s.photo,
      bio: s.bio,
      links: s.links,
    });
  }

  ADVISORY_SEATS.forEach((seat, i) => {
    const h = seat.holder;
    const first = h?.firstName ?? seat.designation;
    const last = h?.lastName ?? "(name pending)";
    const b = base(`${first} ${last}`, now, {});
    out.push({
      ...EMPTY,
      ...b,
      id: seat.id,
      slug: h ? b.slug : seat.id,
      type: "staff",
      ...(h?.title
        ? {
            fullName: `${h.title} ${b.fullName}`,
            fullNameLower: `${h.title} ${b.fullName}`.toLowerCase(),
          }
        : {}),
      designation: seat.designation,
      photoPath: h?.photo ?? null,
      headline: h?.headline ?? null,
      links: h?.website ? { website: h.website } : {},
      leadershipGroup: "advisory",
      visibility: h ? "public" : "hidden",
      rank: i + 1,
    });
  });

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
