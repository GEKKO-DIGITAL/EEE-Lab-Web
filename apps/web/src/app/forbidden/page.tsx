import Link from "next/link";
import { ShieldOff } from "lucide-react";

import { Logo } from "@/components/eee/logo";
import { Button } from "@/components/ui/button";

export const metadata = { title: "No access" };

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <span className="bg-warning/12 text-warning flex size-12 items-center justify-center rounded-full">
        <ShieldOff className="size-6" />
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          You don't have access to this area
        </h1>
        <p className="text-muted-foreground max-w-sm text-pretty">
          If you think you should, ask a department admin to update your role.
        </p>
      </div>
      <div className="flex gap-3">
        <Button asChild>
          <Link href="/portal">My portal</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Home</Link>
        </Button>
      </div>
    </main>
  );
}
