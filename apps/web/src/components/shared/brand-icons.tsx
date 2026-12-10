import { Globe, Linkedin } from "lucide-react";
import {
  siFacebook,
  siGithub,
  siGooglescholar,
  siOrcid,
  siResearchgate,
  siScopus,
} from "simple-icons";

import type { Links } from "@eee/schemas";

import { cn } from "@/lib/utils";

type IconProps = { className?: string };

/** Renders an official brand mark (Simple Icons, CC0 paths) in its brand colour. */
function Brand({ icon, color, className }: IconProps & { icon: { path: string }; color?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("size-4 shrink-0", className)}
      fill={color ?? "currentColor"}
    >
      <path d={icon.path} />
    </svg>
  );
}

const GoogleScholarIcon = (p: IconProps) => <Brand icon={siGooglescholar} color="#4285F4" {...p} />;
const OrcidIcon = (p: IconProps) => <Brand icon={siOrcid} color="#A6CE39" {...p} />;
const ResearchGateIcon = (p: IconProps) => <Brand icon={siResearchgate} color="#00CCBB" {...p} />;
const ScopusIcon = (p: IconProps) => <Brand icon={siScopus} color="#E9711C" {...p} />;
const FacebookIcon = (p: IconProps) => <Brand icon={siFacebook} color="#0866FF" {...p} />;
/** GitHub's mark is near-black, so it follows the text colour to stay visible in dark mode. */
const GithubIcon = (p: IconProps) => <Brand icon={siGithub} {...p} />;

/**
 * Web of Science has no mark in the open icon sets, so this is a neutral "WoS" monogram rather
 * than an imitation of Clarivate's logo.
 */
function WebOfScienceIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-4 shrink-0", className)}>
      <rect x="1" y="4" width="22" height="16" rx="3" fill="#5E33BF" />
      <text
        x="12"
        y="15.2"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fill="#fff"
      >
        WoS
      </text>
    </svg>
  );
}

export type ProfileLinkKey = keyof Links;

/** Display order, label and icon for every external profile a person can list. */
export const PROFILE_LINKS: ReadonlyArray<{
  key: ProfileLinkKey;
  label: string;
  Icon: (p: IconProps) => React.ReactNode;
  placeholder: string;
}> = [
  {
    key: "scholar",
    label: "Google Scholar",
    Icon: GoogleScholarIcon,
    placeholder: "https://scholar.google.com/citations?user=…",
  },
  {
    key: "orcid",
    label: "ORCID",
    Icon: OrcidIcon,
    placeholder: "https://orcid.org/0000-0000-0000-0000",
  },
  {
    key: "researchgate",
    label: "ResearchGate",
    Icon: ResearchGateIcon,
    placeholder: "https://www.researchgate.net/profile/…",
  },
  {
    key: "scopus",
    label: "Scopus",
    Icon: ScopusIcon,
    placeholder: "https://www.scopus.com/authid/detail.uri?authorId=…",
  },
  {
    key: "webofscience",
    label: "Web of Science",
    Icon: WebOfScienceIcon,
    placeholder: "https://www.webofscience.com/wos/author/record/…",
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    Icon: (p) => (
      <Linkedin className={cn("size-4 shrink-0 text-[#0A66C2]", p.className)} aria-hidden="true" />
    ),
    placeholder: "https://www.linkedin.com/in/…",
  },
  {
    key: "facebook",
    label: "Facebook",
    Icon: FacebookIcon,
    placeholder: "https://www.facebook.com/…",
  },
  { key: "github", label: "GitHub", Icon: GithubIcon, placeholder: "https://github.com/…" },
  {
    key: "website",
    label: "Website",
    Icon: (p) => <Globe className={cn("size-4 shrink-0", p.className)} aria-hidden="true" />,
    placeholder: "https://",
  },
];
