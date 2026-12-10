import Link from "next/link";

import { LatticeCanvas } from "@/components/eee/lattice-canvas";
import { IiucCrest, Logo } from "@/components/eee/logo";
import { QbitKernelsMark } from "@/components/shared/qbitkernels-mark";
import { SocialLinks } from "@/components/shared/social-links";
import { FOOTER_NAV } from "@/config/nav";
import { siteConfig } from "@/config/site";
import { getSiteSettings } from "@/features/site/site.repo";

/** Contact details come from Site settings in the database; siteConfig only fills gaps. */
export async function SiteFooter() {
  const s = await getSiteSettings();
  const name = s?.name || siteConfig.name;
  const address = s?.address || siteConfig.contact.address;
  const email = s?.contactEmail || null;
  const phone = s?.contactPhone || null;
  return (
    <footer className="relative isolate mt-24 overflow-hidden border-t bg-[linear-gradient(160deg,#0a1f6b,#0e2a82)] text-white">
      <LatticeCanvas bond={14} reach={100} />
      <div className="relative mx-auto grid max-w-[1800px] gap-10 px-4 pb-10 pt-16 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-10 2xl:px-16">
        <div className="flex flex-col gap-4">
          <Logo inverse />
          <a
            href="https://www.iiuc.ac.bd/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex max-w-xs items-center gap-3 rounded-xl bg-white/[0.06] p-2.5 ring-1 ring-white/10 transition-colors hover:bg-white/[0.1]"
          >
            {/* The crest's navy shield needs a light plate to read on the navy band. */}
            <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-white">
              <IiucCrest size={38} />
            </span>
            <span className="text-xs leading-snug text-sky-100/85">
              A research lab of the Department of EEE,
              <br />
              International Islamic University Chittagong
            </span>
          </a>
          <p className="max-w-xs text-pretty text-sm text-sky-100/80">{siteConfig.description}</p>
          <address className="text-sm not-italic text-sky-100/80">
            {address}
            {email ? (
              <>
                <br />
                <a
                  href={`mailto:${email}`}
                  className="underline-offset-4 hover:text-white hover:underline"
                >
                  {email}
                </a>
              </>
            ) : null}
            {phone ? (
              <>
                <br />
                <span className="num">{phone}</span>
              </>
            ) : null}
          </address>
          <SocialLinks email={email} social={s?.social} tone="inverse" />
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
        <div className="mx-auto flex max-w-[1800px] flex-col gap-2 px-4 py-5 text-xs text-sky-100/70 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6 lg:px-10 2xl:px-16">
          <span>
            © {new Date().getFullYear()} {name}. All rights reserved.
          </span>
          <span>
            {siteConfig.department}, {siteConfig.institution}
          </span>
          <span className="inline-flex items-center gap-1.5">
            Developed and maintained by
            <a
              href="https://qbitkernels.com"
              target="_blank"
              rel="noopener noreferrer"
              className="qk-credit inline-flex items-center gap-1.5 font-medium text-white/90 underline-offset-4 hover:text-white hover:underline"
            >
              <QbitKernelsMark />
              QbitKernels
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
