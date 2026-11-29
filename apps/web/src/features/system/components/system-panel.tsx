"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, GraduationCap, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { runAlumniTransitionNowAction } from "@/features/graduation/actions";
import { recomputeStatsAction } from "@/features/site/actions";

export function ExportPanel({
  options,
  canExport,
}: {
  options: { key: string; label: string }[];
  canExport: boolean;
}) {
  const [collection, setCollection] = useState(options[0]?.key ?? "people");
  const [format, setFormat] = useState<"csv" | "json">("csv");
  if (!canExport) return null;
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5">
        <div>
          <h2 className="text-sm font-semibold">Export data</h2>
          <p className="text-muted-foreground text-xs">
            Downloads a snapshot as CSV or JSON Lines. Internal fields such as session data and
            search indexes are never included. Each export is recorded in the activity log.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-48 flex-col gap-1.5">
            <span className="text-xs font-medium">Collection</span>
            <Select value={collection} onValueChange={setCollection}>
              <SelectTrigger>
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
          <div className="flex w-32 flex-col gap-1.5">
            <span className="text-xs font-medium">Format</span>
            <Select value={format} onValueChange={(v) => setFormat(v as "csv" | "json")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="csv">CSV</SelectItem>
                <SelectItem value="json">JSON Lines</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button asChild className="press">
            <a
              href={`/api/admin/export?collection=${encodeURIComponent(collection)}&format=${format}`}
              download
            >
              <Download className="size-4" /> Download
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function StatsPanel({ stats }: { stats: { label: string; value: number }[] }) {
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
    <Card>
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">Public headline numbers</h2>
            <p className="text-muted-foreground text-xs">
              Shown on the landing page. They are recounted automatically every hour; refresh now if
              something looks off.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={recompute} disabled={pending}>
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}{" "}
            Recount
          </Button>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="bg-muted/30 rounded-lg border px-3 py-2">
              <dt className="text-muted-foreground text-[11px] uppercase tracking-wide">
                {s.label}
              </dt>
              <dd className="num text-lg font-semibold">{s.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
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
    <Card>
      <CardContent className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">Automated Alumni transition</h2>
            <p className="text-muted-foreground text-xs">
              Runs automatically every day at 02:00 Asia/Dhaka via Cloud Scheduler. Students whose
              expected graduation year is before <span className="num">{currentYear}</span> move to
              Alumni unless paused by a pending year-gap extension.
            </p>
          </div>
          {canRun ? (
            <Button
              variant="outline"
              size="sm"
              className="press"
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
          ) : null}
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="bg-muted/30 rounded-lg border px-3 py-2">
            <dt className="text-muted-foreground text-[11px] uppercase tracking-wide">
              Cutoff year
            </dt>
            <dd className="num text-lg font-semibold">&lt; {currentYear}</dd>
          </div>
          <div className="bg-muted/30 rounded-lg border px-3 py-2">
            <dt className="text-muted-foreground text-[11px] uppercase tracking-wide">
              Ready to transition
            </dt>
            <dd className="num text-lg font-semibold">{eligibleCount}</dd>
          </div>
          <div className="bg-muted/30 rounded-lg border px-3 py-2">
            <dt className="text-muted-foreground text-[11px] uppercase tracking-wide">
              Paused (year-gap)
            </dt>
            <dd className="num text-lg font-semibold">{pausedCount}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
