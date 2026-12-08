"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Logo } from "@/components/eee/logo";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [retrying, start] = useTransition();

  useEffect(() => {
    // Server logs carry the full error; the browser only gets the digest.
    console.error("[app-error]", error.digest ?? error.message);
  }, [error]);

  function handleRetry() {
    start(() => {
      router.refresh();
      reset();
    });
  }

  function handleGoHome() {
    window.location.assign("/");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <div className="flex flex-col gap-2">
        <span className="num text-muted-foreground text-xs uppercase tracking-[0.2em]">
          Fault detected
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-muted-foreground max-w-sm text-pretty">
          We&apos;ve been notified. You can try again, or head back to the home page.
        </p>
      </div>
      <div className="flex gap-3">
        <Button type="button" onClick={handleRetry} disabled={retrying}>
          {retrying ? <Loader2 className="size-4 animate-spin" /> : null}
          Try again
        </Button>
        <Button type="button" variant="outline" onClick={handleGoHome}>
          Go home
        </Button>
      </div>
    </main>
  );
}
