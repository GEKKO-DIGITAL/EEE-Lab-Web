import { SmoothScroll } from "@/components/astryx/smooth-scroll";
import { ScrollProgress } from "@/components/astryx/scroll-progress";
import { IntroSplash } from "@/components/brand/intro-splash";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <IntroSplash />
      <SmoothScroll />
      <ScrollProgress />
      <SiteHeader />
      <main id="main" className="flex-1 overflow-x-clip">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
