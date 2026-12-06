import Link from "next/link";

import { LatticeCanvas } from "@/components/eee/lattice-canvas";
import { Logo } from "@/components/eee/logo";
import { FOOTER_NAV } from "@/config/nav";
import { siteConfig } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="relative isolate mt-24 overflow-hidden border-t bg-[linear-gradient(160deg,#0a1f6b,#0e2a82)] text-white">
      <LatticeCanvas bond={20} reach={120} />
      <div className="relative mx-auto grid max-w-[1800px] gap-10 px-4 pb-10 pt-16 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-10 2xl:px-16">
        <div className="flex flex-col gap-4">
          <Logo inverse />
          <p className="max-w-xs text-pretty text-sm text-sky-100/80">{siteConfig.description}</p>
          <address className="text-sm not-italic text-sky-100/80">
            {siteConfig.contact.address}
            <br />
            <a href={`mailto:${siteConfig.contact.email}`} className="hover:text-white">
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
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-300">
              {group.heading}
            </p>
            {group.items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                className="w-fit text-sm text-white/85 transition-colors hover:text-white hover:underline"
              >
                {i.label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="relative border-t border-white/15">
        <div className="mx-auto flex max-w-[1800px] flex-col gap-2 px-4 py-5 text-xs text-sky-100/70 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10 2xl:px-16">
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
