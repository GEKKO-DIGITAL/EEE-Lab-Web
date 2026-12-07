import { headers } from "next/headers";

import { toViewerChip } from "@eee/schemas";

import { SmoothScroll } from "@/components/astryx/smooth-scroll";
import { ScrollProgress } from "@/components/astryx/scroll-progress";
import { IntroSplash } from "@/components/brand/intro-splash";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { getViewer } from "@/lib/auth/session";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [viewer, nonce] = await Promise.all([
    getViewer(),
    headers().then((h) => h.get("x-nonce") ?? undefined),
  ]);
  return (
    <div className="flex min-h-dvh flex-col">
      <IntroSplash nonce={nonce} />
      <SmoothScroll />
      <ScrollProgress />
      <SiteHeader viewer={viewer ? toViewerChip(viewer) : null} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
