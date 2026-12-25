import type {
  Achievement,
  AuditLog,
  Event,
  GalleryAlbum,
  GalleryPhoto,
  Message,
  News,
  Opportunity,
  Paper,
  Person,
  Project,
  PublicStats,
  ResearchArea,
  SiteSettings,
  User,
} from "@eee/schemas";

import { buildMrslPeople } from "@/lib/mrsl/build-members";

export type Dataset = {
  researchAreas: ResearchArea[];
  people: Person[];
  users: User[];
  papers: Paper[];
  events: Event[];
  news: News[];
  projects: Project[];
  achievements: Achievement[];
  albums: Array<GalleryAlbum & { photos: GalleryPhoto[] }>;
  opportunities: Opportunity[];
  messages: Message[];
  auditLogs: AuditLog[];
  stats: PublicStats;
  settings: SiteSettings;
};

/**
 * Starting site settings for the lab. An admin can still change these in Site settings.
 */
export function initialSettings(now: string): SiteSettings {
  return {
    name: "Materials Research and Simulation Lab",
    shortName: "MRSL",
    tagline: "Dept. of EEE · IIUC",
    heroTitle: "Materials Research and Simulation Lab",
    heroSubtitle:
      "A research group of the Department of EEE at IIUC, directed by Dr. Md. Zahid Hasan and Md. Rasheduzzaman, where students study and simulate materials from thesis project to graduate school.",
    contactEmail: "mrsl.eee@iiuc.ac.bd",
    contactPhone: "",
    address:
      "Department of Electrical and Electronic Engineering, International Islamic University Chittagong, Kumira, Chattogram-4318, Bangladesh",
    social: {
      facebook: "https://www.facebook.com/mrsl.iiuc/",
      linkedin: "https://www.linkedin.com/company/materials-research-and-simulation-lab/",
      youtube: "",
      twitter: "",
    },
    features: { publicSignUp: true, opportunities: false, gallery: false, projectsShowcase: false },
    about: { title: "", body: "", established: "", tools: [] },
    partners: [],
    onboarding: { enabled: true, heading: "", summary: "", steps: [], prerequisites: [] },
    resources: { intro: "", software: [], hardware: [], guides: [] },
    updatedAt: now,
    updatedBy: null,
  };
}

/**
 * Local-only sign-in accounts for `AUTH_MODE=demo` (never in production, never in Firestore).
 * They hold no profile, so nothing about them shows on the public site.
 */
function localAccounts(now: string): User[] {
  const roles = ["student", "alumni", "admin", "superadmin", "masteradmin"] as const;
  return roles.map((role) => ({
    uid: `demo-${role}`,
    tenantId: "eee",
    email: `${role}@local.test`,
    emailVerified: true,
    displayName: `Local ${role}`,
    photoURL: null,
    role,
    status: "active",
    personId: null,
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 0,
    lastLoginAt: null,
    approvedAt: now,
    approvedBy: null,
    createdAt: now,
    updatedAt: now,
  }));
}

/**
 * The lab's real starting data: the MRSL roster, the Joint Directors and Advisory Board, and the
 * site settings. Everything else (papers, news, research areas) is added from the dashboard.
 */
export function buildLabDataset(opts: { now?: string; localAccounts?: boolean } = {}): Dataset {
  const now = opts.now ?? new Date().toISOString();
  const people = buildMrslPeople(now);
  const visible = people.filter((p) => p.visibility === "public");
  return {
    researchAreas: [],
    people,
    users: opts.localAccounts ? localAccounts(now) : [],
    papers: [],
    events: [],
    news: [],
    projects: [],
    achievements: [],
    albums: [],
    opportunities: [],
    messages: [],
    auditLogs: [],
    stats: {
      students: visible.filter((p) => p.type === "student").length,
      alumni: visible.filter((p) => p.type === "alumni").length,
      teachers: visible.filter((p) => p.type === "teacher").length,
      papers: 0,
      events: 0,
      projects: 0,
      researchAreas: 0,
      updatedAt: now,
    },
    settings: initialSettings(now),
  };
}
