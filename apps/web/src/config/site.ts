/**
 * Static site configuration. Editable copy lives in Firestore `settings/site`;
 * these are the compile-time defaults and fallbacks.
 */
export const siteConfig = {
  name: "Materials Research and Simulation Lab",
  shortName: "MRSL",
  tagline: "Dept. of EEE · IIUC",
  institution: "International Islamic University Chittagong",
  department: "Department of Electrical and Electronic Engineering",
  description:
    "The Materials Research and Simulation Lab (MRSL) of the Department of EEE, International Islamic University Chittagong: people, research, publications and news.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  locale: "en",
  /** Placeholders until the lab confirms its real contact details (editable in Site settings). */
  contact: {
    email: "mrsl@example.edu",
    phone: "",
    address:
      "Department of Electrical and Electronic Engineering, International Islamic University Chittagong",
  },
  social: {
    facebook: "",
    linkedin: "",
    youtube: "",
  },
} as const;

export type SiteConfig = typeof siteConfig;
