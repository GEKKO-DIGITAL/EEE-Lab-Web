"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import { MultimeterStat } from "@/components/eee/multimeter-stat";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { runAlumniTransitionNowAction } from "@/features/graduation/actions";
import {
  IpBlocklistPanel,
  type BlockedIpRow,
} from "@/features/system/components/ip-blocklist-panel";
import { recomputeStatsAction } from "@/features/site/actions";

type SystemTab = "overview" | "transition" | "export" | "security";

export type SystemStatItem = { label: string; value: number };
export type ExportOption = { key: string; label: string };

export function SystemTabs({
  stats,
  environment,
  transition,
  exportOptions,
  canExport,
  blockedIps,
}: {
  stats: SystemStatItem[];
  environment: {
    dataSource: string;
    authMode: string;
    statsUpdated: string;
  };
  transition: {
    currentYear: number;
    eligibleCount: number;
    pausedCount: number;
    canRun: boolean;
  };
  exportOptions: ExportOption[];
  canExport: boolean;
  /** Present only for viewers allowed to manage the IP blocklist. */
  blockedIps?: BlockedIpRow[];
}) {
  const [activeTab, setActiveTab] = useState<SystemTab>("overview");
  const tabTriggerClass =
    "data-[state=active]:text-primary after:bg-primary focus-visible:ring-0 flex-none rounded-none border-0 px-1.5 pb-3 pt-1 text-sm font-medium shadow-none after:bottom-0 after:h-[2px] focus-visible:border-transparent data-[state=active]:border-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none";

  const tabOptions: Array<{ value: SystemTab; label: string; badge?: number }> = [
    { value: "overview", label: "Overview" },
    {
      value: "transition",
      label: "Alumni transition",
      badge: transition.eligibleCount > 0 ? transition.eligibleCount : undefined,
    },
    ...(canExport ? [{ value: "export" as const, label: "Export data" }] : []),
    ...(blockedIps ? [{ value: "security" as const, label: "Security" }] : []),
  ];

  return (
    <Tabs
      value={activeTab}
      onValueChange={(v) => setActiveTab(v as SystemTab)}
      className="flex flex-col gap-6"
    >
      <div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-14 z-20 -mx-4 border-b px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 2xl:-mx-14 2xl:px-14">
        <div className="py-3 md:hidden">
          <Label htmlFor="system-section-select" className="sr-only">
            System section
          </Label>
          <Select value={activeTab} onValueChange={(v) => setActiveTab(v as SystemTab)}>
            <SelectTrigger id="system-section-select" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tabOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                  {typeof opt.badge === "number" ? ` (${opt.badge})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="border-border -mx-1 hidden overflow-x-auto overflow-y-hidden px-1 [scrollbar-width:none] md:block [&::-webkit-scrollbar]:hidden">
          <TabsList
            variant="line"
            className="h-auto w-max min-w-full justify-start gap-2 rounded-none p-0 sm:gap-5"
          >
            <TabsTrigger value="overview" className={tabTriggerClass}>
              Overview
            </TabsTrigger>
            <TabsTrigger value="transition" className={tabTriggerClass}>
              <span>Alumni transition</span>
              {transition.eligibleCount > 0 ? (
                <span className="num bg-copper/15 text-copper rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none">
                  {transition.eligibleCount}
                </span>
              ) : null}
            </TabsTrigger>
            {canExport ? (
              <TabsTrigger value="export" className={tabTriggerClass}>
                Export data
              </TabsTrigger>
            ) : null}
            {blockedIps ? (
              <TabsTrigger value="security" className={tabTriggerClass}>
                Security
              </TabsTrigger>
            ) : null}
          </TabsList>
        </div>
      </div>

      <TabsContent value="overview" className="mt-0 flex flex-col gap-6">
        <StatsPanel stats={stats} />
        <SystemSection
          title="Environment"
          description="Active database, authentication provider, and stats cache status."
        >
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="bg-muted/30 rounded-lg border px-3.5 py-2.5">
              <dt className="text-muted-foreground text-[11px] uppercase tracking-wide">
                Data source
              </dt>
              <dd className="mt-0.5 text-sm font-medium">{environment.dataSource}</dd>
            </div>
            <div className="bg-muted/30 rounded-lg border px-3.5 py-2.5">
              <dt className="text-muted-foreground text-[11px] uppercase tracking-wide">Sign-in</dt>
              <dd className="mt-0.5 text-sm font-medium">{environment.authMode}</dd>
            </div>
            <div className="bg-muted/30 rounded-lg border px-3.5 py-2.5">
              <dt className="text-muted-foreground text-[11px] uppercase tracking-wide">
                Stats updated
              </dt>
              <dd className="num mt-0.5 text-sm font-medium">{environment.statsUpdated}</dd>
            </div>
          </dl>
        </SystemSection>
      </TabsContent>

      <TabsContent value="transition" className="mt-0 flex flex-col gap-6">
        <AlumniTransitionPanel {...transition} />
      </TabsContent>

      {canExport ? (
        <TabsContent value="export" className="mt-0 flex flex-col gap-6">
          <ExportPanel options={exportOptions} canExport={canExport} />
        </TabsContent>
      ) : null}

      {blockedIps ? (
        <TabsContent value="security" className="mt-0 flex flex-col gap-6">
          <SystemSection
            title="IP blocklist"
            description="Block an address that is abusing the portal. Find addresses in the Activity log."
          >
            <IpBlocklistPanel rows={blockedIps} />
          </SystemSection>
        </TabsContent>
      ) : null}
    </Tabs>
  );
}

export function ExportPanel({
  options,
  canExport,
}: {
  options: ExportOption[];
  canExport: boolean;
}) {
  const [collection, setCollection] = useState(options[0]?.key ?? "people");
  const [format, setFormat] = useState<"csv" | "json">("csv");
  if (!canExport) return null;
  return (
    <div className="flex flex-col gap-6">
      <SystemSection
        title="Custom snapshot"
        description="Downloads a snapshot as CSV or JSON Lines. Internal fields such as session data and search indexes are never included. Each export is recorded in the activity log."
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor="export-collection" className="text-xs font-medium">
              Collection
            </Label>
            <Select value={collection} onValueChange={setCollection}>
              <SelectTrigger id="export-collection" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.key} value={o.key}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex w-full flex-col gap-1.5 sm:w-40">
            <Label htmlFor="export-format" className="text-xs font-medium">
              Format
            </Label>
            <Select value={format} onValueChange={(v) => setFormat(v as "csv" | "json")}>
              <SelectTrigger id="export-format" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="csv">CSV</SelectItem>
                <SelectItem value="json">JSON Lines</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button asChild className="press w-full sm:w-auto">
            <a
              href={`/api/admin/export?collection=${encodeURIComponent(collection)}&format=${format}`}
              download
            >
              <Download className="size-4" /> Download
            </a>
          </Button>
        </div>
      </SystemSection>

      <SystemSection
        title="Quick exports"
        description="One-click CSV or JSON Lines downloads for every collection."
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {options.map((opt) => (
            <div
              key={opt.key}
              className="bg-muted/20 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Database className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                <span className="truncate text-sm font-medium">{opt.label}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" asChild>
                  <a
                    href={`/api/admin/export?collection=${encodeURIComponent(opt.key)}&format=csv`}
                    download
                    aria-label={`Download ${opt.label} as CSV`}
                  >
                    <FileSpreadsheet className="size-3.5" aria-hidden="true" /> CSV
                  </a>
                </Button>
                <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs" asChild>
                  <a
                    href={`/api/admin/export?collection=${encodeURIComponent(opt.key)}&format=json`}
                    download
                    aria-label={`Download ${opt.label} as JSON Lines`}
                  >
                    <FileJson className="size-3.5" aria-hidden="true" /> JSON
                  </a>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SystemSection>
    </div>
  );
}

export function StatsPanel({ stats }: { stats: SystemStatItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  function recompute() {
    start(async () => {
      const res = await recomputeStatsAction();
      if (res.ok) {
        toast.success("Public numbers refreshed");
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    });
  }
  return (
    <SystemSection
      title="Public headline numbers"
      description="Shown on the landing page. Recounted automatically every hour; refresh now if something looks off."
      action={
        <Button
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
          onClick={recompute}
          disabled={pending}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}{" "}
          Recount
        </Button>
      }
    >
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        {stats.map((s) => (
          <div key={s.label} className="bg-muted/30 rounded-lg border px-3 py-2.5">
            <dt className="text-muted-foreground truncate text-[11px] uppercase tracking-wide">
              {s.label}
            </dt>
            <dd className="num mt-0.5 text-xl font-semibold">{s.value}</dd>
          </div>
        ))}
      </dl>
    </SystemSection>
  );
}

export function AlumniTransitionPanel({
  currentYear,
  eligibleCount,
  pausedCount,
  canRun,
}: {
  currentYear: number;
  eligibleCount: number;
  pausedCount: number;
  canRun: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function runNow() {
    start(async () => {
      const res = await runAlumniTransitionNowAction();
      if (!res.ok) {
        toast.error(res.error.title, { description: res.error.description });
        return;
      }
      const { transitionedPeople, transitionedAccounts, pausedExtensions } = res.data;
      if (transitionedPeople === 0) {
        toast.info(
          pausedExtensions > 0
            ? `No students transitioned (${pausedExtensions} paused for year-gap review).`
            : "All eligible students are already up to date.",
        );
      } else {
        toast.success(
          `Transitioned ${transitionedPeople} student${transitionedPeople === 1 ? "" : "s"} to Alumni`,
          {
            description: `${transitionedAccounts} linked login${transitionedAccounts === 1 ? "" : "s"} updated${pausedExtensions > 0 ? ` · ${pausedExtensions} extension${pausedExtensions === 1 ? "" : "s"} paused` : ""}.`,
          },
        );
      }
      router.refresh();
    });
  }

  return (
    <SystemSection
      title="Automated Alumni transition"
      description={`Runs automatically every day at 02:00 Asia/Dhaka via Cloud Scheduler. Students whose expected graduation year is before ${currentYear} move to Alumni unless paused by a pending year-gap extension.`}
      action={
        canRun ? (
          <Button
            variant="outline"
            size="sm"
            className="press w-full sm:w-auto"
            onClick={runNow}
            disabled={pending}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <GraduationCap className="size-4" />
            )}{" "}
            Run transition now
          </Button>
        ) : null
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MultimeterStat label="Cutoff year" value={`< ${currentYear}`} />
        <MultimeterStat
          label="Ready to transition"
          value={eligibleCount}
          tone={eligibleCount > 0 ? "copper" : "default"}
        />
        <MultimeterStat label="Paused (year-gap)" value={pausedCount} />
      </div>
    </SystemSection>
  );
}

function SystemSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-card grid gap-4 rounded-xl border p-4 sm:gap-5 sm:p-5 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
        </div>
        {action ? <div className="pt-1">{action}</div> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">{children}</div>
    </section>
  );
}
