import { Linkedin, Mail } from "lucide-react";
import { siFacebook, siX, siYoutube } from "simple-icons";

import type { SiteSettings } from "@eee/schemas";

import { cn } from "@/lib/utils";

function Mark({ path, className }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-4", className)}>
      <path d={path} fill="currentColor" />
    </svg>
  );
}

function emailHref(address: string): string {
  const trimmed = address.trim();
  if (trimmed.toLowerCase().endsWith("@gmail.com")) {
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(trimmed)}`;
  }
  return `mailto:${trimmed}`;
}

type Item = { label: string; title?: string; href: string; icon: React.ReactNode; hover: string };

/**
 * Round icon buttons for the lab's email and social profiles. Links come from Site settings, so an
 * admin adds or removes them without a code change; empty ones are skipped.
 */
export function SocialLinks({
  email,
  social,
  tone = "light",
  className,
}: {
  email?: string | null;
  social?: SiteSettings["social"] | null;
  /** `inverse` for dark backgrounds such as the footer. */
  tone?: "light" | "inverse";
  className?: string;
}) {
  const candidates: Array<Item | null> = [
    email
      ? {
          label: "Email",
          title: `Email ${email}`,
          href: emailHref(email),
          icon: <Mail className="size-4" />,
          hover: "hover:bg-[#ea4335]",
        }
      : null,
    social?.facebook
      ? {
          label: "Facebook",
          href: social.facebook,
          icon: <Mark path={siFacebook.path} />,
          hover: "hover:bg-[#0866ff]",
        }
      : null,
    social?.linkedin
      ? {
          label: "LinkedIn",
          href: social.linkedin,
          icon: <Linkedin className="size-4" />,
          hover: "hover:bg-[#0a66c2]",
        }
      : null,
    social?.youtube
      ? {
          label: "YouTube",
          href: social.youtube,
          icon: <Mark path={siYoutube.path} />,
          hover: "hover:bg-[#ff0000]",
        }
      : null,
    social?.twitter
      ? {
          label: "X",
          href: social.twitter,
          icon: <Mark path={siX.path} />,
          hover: "hover:bg-black",
        }
      : null,
  ];
  const items = candidates.filter((i): i is Item => i !== null);
  if (items.length === 0) return null;

  return (
    <ul className={cn("flex flex-wrap gap-2", className)} aria-label="Contact and social links">
      {items.map((i) => (
        <li key={i.label}>
          <a
            href={i.href}
            target={i.href.startsWith("mailto:") ? undefined : "_blank"}
            rel="noopener noreferrer"
            aria-label={i.label}
            title={i.title ?? i.label}
            className={cn(
              "focus-visible:ring-ring inline-flex size-9 items-center justify-center rounded-full border transition-[background-color,color,border-color,translate,scale] duration-200 hover:-translate-y-0.5 hover:scale-110 hover:border-transparent hover:text-white focus-visible:outline-none focus-visible:ring-2 motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100",
              tone === "inverse"
                ? "border-white/25 bg-white/5 text-white/85"
                : "bg-card text-muted-foreground",
              i.hover,
            )}
          >
            {i.icon}
          </a>
        </li>
      ))}
    </ul>
  );
}
