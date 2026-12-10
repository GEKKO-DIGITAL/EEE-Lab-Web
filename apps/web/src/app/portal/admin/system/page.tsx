import type { Metadata } from "next";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { env } from "@/env";
import { previewAlumniTransition } from "@/features/graduation/transition";
import { getPublicStats } from "@/features/site/site.repo";
import { SystemTabs } from "@/features/system/components/system-panel";
import { EXPORT_KEYS, EXPORTABLE } from "@/features/system/export";
import { requirePermission } from "@/lib/auth/guards";
import { formatRelative } from "@/lib/format";
import { listBlockedIps } from "@/lib/security/ip-blocklist";

export const metadata: Metadata = { title: "Data & export" };

export default async function SystemPage() {
  const viewer = await requirePermission("data:export");
  const [stats, transitionPreview, blocked] = await Promise.all([
    getPublicStats(),
    previewAlumniTransition(),
    listBlockedIps(),
  ]);
  const options = EXPORT_KEYS.map((k) => ({ key: k, label: EXPORTABLE[k].label }));
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Data & export"
        description="Operational tools for the platform owner."
      />
      <SystemTabs
        stats={[
          { label: "Students", value: stats.students },
          { label: "Alumni", value: stats.alumni },
          { label: "Supervisors", value: stats.teachers },
          { label: "Papers", value: stats.papers },
          { label: "Events", value: stats.events },
          { label: "Projects", value: stats.projects },
          { label: "Research areas", value: stats.researchAreas },
        ]}
        environment={{
          dataSource: env.DATA_SOURCE === "memory" ? "Demo (in-memory fixtures)" : "Firestore",
          authMode: env.AUTH_MODE === "demo" ? "Demo accounts" : "Firebase Authentication",
          statsUpdated: formatRelative(stats.updatedAt) || "never",
        }}
        transition={{
          currentYear: transitionPreview.currentYear,
          eligibleCount: transitionPreview.eligibleCount,
          pausedCount: transitionPreview.pausedCount,
          canRun: viewer.role === "masteradmin",
        }}
        exportOptions={options}
        canExport={can(viewer.role, "data:export")}
        blockedIps={blocked.map((b) => ({
          id: b.id,
          ip: b.ip,
          reason: b.reason,
          blockedByName: b.blockedByName,
          createdAt: b.createdAt,
          expiresAt: b.expiresAt,
        }))}
      />
    </div>
  );
}
