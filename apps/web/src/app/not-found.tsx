import Link from "next/link";

import { CircuitGrid } from "@/components/eee/circuit-grid";
import { Logo } from "@/components/eee/logo";
import { Waveform } from "@/components/eee/waveform";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-8 overflow-hidden px-6 text-center">
      <CircuitGrid />
      <Logo />
      <div className="text-destructive/60 w-full max-w-md">
        <Waveform kind="pulse" animate={false} className="h-16" />
      </div>
      <div className="flex flex-col gap-2">
        <span className="num text-muted-foreground text-xs uppercase tracking-[0.2em]">
          Open circuit · 404
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">We couldn't find that page</h1>
        <p className="text-muted-foreground max-w-sm text-pretty">
          It may have been moved or removed. Try the home page or search.
        </p>
      </div>
      <div className="flex gap-3">
        <Button asChild>
          <Link href="/">Go home</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/search">Search</Link>
        </Button>
      </div>
    </main>
  );
}
