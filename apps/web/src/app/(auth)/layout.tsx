import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { homeFor } from "@eee/rbac";

import { CircuitGrid } from "@/components/eee/circuit-grid";
import { Logo } from "@/components/eee/logo";
import { MaterialsWatermark } from "@/components/eee/materials-watermark";
import { Waveform } from "@/components/eee/waveform";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { getCurrentUser } from "@/lib/auth/session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getCurrentUser();
  // Signed-in members are sent to their dashboard, except on /forgot-password: Google-only
  // accounts use it ("Set a password" on My profile) to add a password while signed in.
  const pathname = (await headers()).get("x-pathname") ?? "";
  const settingPassword = pathname === "/forgot-password";
  if (viewer && viewer.status === "active" && viewer.role !== "pending" && !settingPassword) {
    redirect(homeFor(viewer.role));
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="bg-surface relative isolate hidden overflow-hidden border-r lg:flex lg:flex-col lg:justify-between lg:p-12">
        <CircuitGrid fade={false} />
        {/* Decoration stays clear of the text: the wave runs in a low band above the footnote,
            faded at both ends, and the materials watermark sits in the top-right corner. */}
        <div
          aria-hidden="true"
          className="text-trace/30 pointer-events-none absolute inset-x-0 bottom-20 -z-10 h-24 [mask-image:linear-gradient(90deg,transparent,#000_20%,#000_80%,transparent)]"
        >
          <Waveform kind="sine" grid className="h-full" />
        </div>
        <MaterialsWatermark className="right-8 top-24 h-40 w-auto" />
        <Logo withCrest />
        <div className="flex max-w-md flex-col gap-4">
          <span className="eyebrow">Member portal</span>
          <h2 className="text-balance text-3xl font-semibold tracking-tight">
            One account for your whole time in the department, and after.
          </h2>
          <p className="text-muted-foreground text-pretty">
            Students, alumni and faculty use the same sign-in. What you can see and do depends on
            the role an admin assigns you.
          </p>
        </div>
        <p className="num text-muted-foreground text-xs">
          Your personal details are never shown publicly without your consent.
        </p>
      </aside>
      <div className="relative flex flex-col">
        <header className="flex items-center justify-between px-6 py-5 lg:px-10">
          <div className="lg:hidden">
            <Logo />
          </div>
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground hidden text-sm lg:inline"
          >
            ← Back to site
          </Link>
          <ThemeToggle />
        </header>
        <main className="flex flex-1 items-center justify-center px-6 pb-16 lg:px-10">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}
