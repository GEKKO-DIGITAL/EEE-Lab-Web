/**
 * Static site configuration. Editable copy lives in Firestore `settings/site`;
 * these are the compile-time defaults and fallbacks.
 */
export const siteConfig = {
  name: "Department of EEE",
  shortName: "EEE",
  tagline: "Electrical & Electronic Engineering",
  description:
    "The official platform of the Department of Electrical and Electronic Engineering: people, research, publications, events and opportunities.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  locale: "en",
  contact: {
    email: "eee@university.edu",
    phone: "+880 0000-000000",
    address: "Faculty of Engineering, University Campus",
  },
  social: {
    facebook: "https://facebook.com",
    linkedin: "https://linkedin.com",
    youtube: "https://youtube.com",
  },
} as const;

export type SiteConfig = typeof siteConfig;
