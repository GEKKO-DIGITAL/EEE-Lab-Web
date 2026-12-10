"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Loader2 } from "lucide-react";

import { ENABLED_ROLES, type Role } from "@eee/rbac";

import { Button } from "@/components/ui/button";
import { demoSignIn } from "@/features/auth/client";

import { AuthError } from "./auth-shared";
import { AuthStatusOverlay } from "./auth-status-overlay";

const LABELS: Record<Role, string> = {
  pending: "Pending applicant",
  student: "Student",
  alumni: "Alumni",
  teacher: "Teacher",
  admin: "Admin",
  superadmin: "Super admin",
  masteradmin: "Master admin",
};

/** Shown only when AUTH_MODE=demo. Signs in as a seeded fixture account. */
export function DemoRolePicker() {
  const router = useRouter();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(role: Role) {
    if (busy !== null) return;
    setBusy(role);
    setError(null);
    try {
      const res = await demoSignIn(role);
      if (!res.ok) {
        setError(res.error.description);
        setBusy(null);
        return;
      }
      qc.clear();
      router.replace(res.data.redirectTo);
      router.refresh();
    } catch {
      setError("Could not sign in right now. Please try again.");
      setBusy(null);
    }
  }

  return (
    <section className="border-copper/50 bg-copper/5 flex flex-col gap-3 rounded-xl border border-dashed p-4">
      <AuthStatusOverlay
        open={busy !== null}
        title="Signing you in…"
        description="Opening the demo portal."
      />
      <div className="flex items-start gap-2.5">
        <FlaskConical className="text-copper mt-0.5 size-4 shrink-0" />
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-medium">Demo mode</p>
          <p className="text-muted-foreground text-xs">
            Sample data is loaded. Pick a role to explore its portal — no password needed.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:grid-cols-3">
        {ENABLED_ROLES.map((r) => (
          <Button
            key={r}
            type="button"
            size="sm"
            variant="outline"
            className="bg-card min-w-0 justify-start"
            disabled={busy !== null}
            onClick={() => void pick(r)}
          >
            {busy === r ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : null}
            <span className="truncate">{LABELS[r]}</span>
          </Button>
        ))}
      </div>
      <AuthError message={error} />
    </section>
  );
}
