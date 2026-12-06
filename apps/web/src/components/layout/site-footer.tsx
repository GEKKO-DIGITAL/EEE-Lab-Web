import Link from "next/link";

import { Logo } from "@/components/eee/logo";
import { Waveform } from "@/components/eee/waveform";
import { FOOTER_NAV } from "@/config/nav";
import { siteConfig } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="bg-surface/60 relative mt-24 border-t">
      <div
        aria-hidden="true"
        className="text-trace/40 pointer-events-none absolute inset-x-0 top-0 h-10"
      >
        <Waveform animate={false} kind="pulse" className="h-10 opacity-40" />
      </div>
      <div className="mx-auto grid max-w-[1800px] gap-10 px-4 pb-10 pt-16 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-10 2xl:px-16">
        <div className="flex flex-col gap-4">
          <Logo />
          <p className="text-muted-foreground max-w-xs text-pretty text-sm">
            {siteConfig.description}
          </p>
          <address className="text-muted-foreground text-sm not-italic">
            {siteConfig.contact.address}
            <br />
            <a href={`mailto:${siteConfig.contact.email}`} className="hover:text-foreground">
              {siteConfig.contact.email}
            </a>
            {siteConfig.contact.phone ? (
              <>
                <br />
                <span className="num">{siteConfig.contact.phone}</span>
              </>
            ) : null}
          </address>
        </div>
        {FOOTER_NAV.map((group) => (
          <nav key={group.heading} aria-label={group.heading} className="flex flex-col gap-2.5">
            <p className="num text-muted-foreground text-[11px] font-semibold uppercase tracking-[0.16em]">
              {group.heading}
            </p>
            {group.items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                className="text-foreground/80 hover:text-foreground w-fit text-sm transition-colors"
              >
                {i.label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="border-t">
        <div className="text-muted-foreground mx-auto flex max-w-[1800px] flex-col gap-2 px-4 py-5 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10 2xl:px-16">
          <span>
            © {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
          </span>
          <span>
            {siteConfig.department}, {siteConfig.institution}
          </span>
        </div>
      </div>
    </footer>
  );
}
