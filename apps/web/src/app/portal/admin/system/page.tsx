import type { Metadata } from "next";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { Card, CardContent } from "@/components/ui/card";
import { env } from "@/env";
import { previewAlumniTransition } from "@/features/graduation/transition";
import { getPublicStats } from "@/features/site/site.repo";
import {
  AlumniTransitionPanel,
  ExportPanel,
  StatsPanel,
} from "@/features/system/components/system-panel";
import { EXPORT_KEYS, EXPORTABLE } from "@/features/system/export";
import { requirePermission } from "@/lib/auth/guards";
import { formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "Data & export" };

export default async function SystemPage() {
  const viewer = await requirePermission("data:export");
  const [stats, transitionPreview] = await Promise.all([
    getPublicStats(),
    previewAlumniTransition(),
  ]);
  const options = EXPORT_KEYS.map((k) => ({ key: k, label: EXPORTABLE[k].label }));
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PortalPageHeader
        title="Data & export"
        description="Operational tools for the platform owner."
      />
      <StatsPanel
        stats={[
          { label: "Students", value: stats.students },
          { label: "Alumni", value: stats.alumni },
          { label: "Supervisors", value: stats.teachers },
          { label: "Papers", value: stats.papers },
          { label: "Events", value: stats.events },
          { label: "Projects", value: stats.projects },
          { label: "Research areas", value: stats.researchAreas },
        ]}
      />
      <AlumniTransitionPanel
        currentYear={transitionPreview.currentYear}
        eligibleCount={transitionPreview.eligibleCount}
        pausedCount={transitionPreview.pausedCount}
        canRun={viewer.role === "masteradmin"}
      />
      <ExportPanel options={options} canExport={can(viewer.role, "data:export")} />
      <Card>
        <CardContent className="flex flex-col gap-2 p-5 text-sm">
          <h2 className="text-sm font-semibold">Environment</h2>
          <dl className="grid grid-cols-[140px_1fr] gap-y-1 text-xs">
            <dt className="text-muted-foreground">Data source</dt>
            <dd className="capitalize">
              {env.DATA_SOURCE === "memory" ? "Demo (in-memory fixtures)" : "Firestore"}
            </dd>
            <dt className="text-muted-foreground">Sign-in</dt>
            <dd>{env.AUTH_MODE === "demo" ? "Demo accounts" : "Firebase Authentication"}</dd>
            <dt className="text-muted-foreground">Stats updated</dt>
            <dd className="num">{formatRelative(stats.updatedAt) || "never"}</dd>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
