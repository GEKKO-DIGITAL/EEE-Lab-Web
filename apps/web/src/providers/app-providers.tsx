"use client";

import { Suspense } from "react";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";

import { MotionProvider } from "@/components/astryx/motion-provider";
import { RouteProgress } from "@/components/astryx/route-progress";
import { PointerGlow } from "@/components/shared/pointer-glow";
import { ScrollReveal } from "@/components/shared/scroll-reveal";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryProvider } from "@/providers/query-provider";

export function AppProviders({ children, nonce }: { children: React.ReactNode; nonce?: string }) {
  return (
    // `nonce` lets next-themes' anti-flash inline script pass the strict CSP from middleware.
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={nonce}
    >
      <QueryProvider>
        <NuqsAdapter>
          <MotionProvider>
            <Suspense fallback={null}>
              <RouteProgress />
              <PointerGlow />
              <ScrollReveal />
            </Suspense>
            <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
          </MotionProvider>
        </NuqsAdapter>
      </QueryProvider>
      <Toaster
        position="bottom-right"
        closeButton
        richColors
        toastOptions={{ classNames: { toast: "font-sans" } }}
      />
    </ThemeProvider>
  );
}
