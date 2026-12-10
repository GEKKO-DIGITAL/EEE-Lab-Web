"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { FieldAlert } from "@/components/ui/field-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { blockIpAction, unblockIpAction } from "@/features/system/security-actions";
import { formatRelative } from "@/lib/format";

export type BlockedIpRow = {
  id: string;
  ip: string;
  reason: string;
  blockedByName: string | null;
  createdAt: string;
  expiresAt: string | null;
};

/** Admin-managed IP blocklist: blocked addresses are refused on every API call and action. */
export function IpBlocklistPanel({ rows }: { rows: BlockedIpRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [ip, setIp] = useState("");
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState("0");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await blockIpAction({ ip, reason, expiresInHours: Number(hours) || 0 });
      if (!res.ok) {
        setErrors(res.error.fieldErrors ?? {});
        toast.error(res.error.title, { description: res.error.description });
        return;
      }
      setErrors({});
      setIp("");
      setReason("");
      setHours("0");
      toast.success("IP address blocked");
      router.refresh();
    });
  }

  function unblock(id: string) {
    start(async () => {
      const res = await unblockIpAction(id);
      if (!res.ok) {
        toast.error(res.error.title, { description: res.error.description });
        return;
      }
      toast.success("IP address unblocked");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={submit}
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_120px_auto] sm:items-end"
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="block-ip">IP address</Label>
          <Input
            id="block-ip"
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            placeholder="203.0.113.7"
            inputMode="text"
            autoComplete="off"
            maxLength={64}
            required
            aria-invalid={errors.ip ? true : undefined}
          />
          {errors.ip ? <FieldAlert>{errors.ip}</FieldAlert> : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="block-reason">Reason</Label>
          <Input
            id="block-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. repeated login attempts"
            maxLength={200}
            required
            aria-invalid={errors.reason ? true : undefined}
          />
          {errors.reason ? <FieldAlert>{errors.reason}</FieldAlert> : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="block-hours">Hours (0 = forever)</Label>
          <Input
            id="block-hours"
            type="number"
            min={0}
            max={8760}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Ban className="size-4" />}
          Block
        </Button>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <ShieldCheck className="size-4" /> No IP addresses are blocked.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
              <span className="num min-w-0 font-mono text-sm font-medium">{r.ip}</span>
              <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
                {r.reason}
              </span>
              <span className="text-muted-foreground text-xs">
                {r.blockedByName ? `${r.blockedByName} · ` : ""}
                {formatRelative(r.createdAt)}
                {r.expiresAt
                  ? ` · until ${new Date(r.expiresAt).toLocaleString()}`
                  : " · permanent"}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => unblock(r.id)}
                aria-label={`Unblock ${r.ip}`}
              >
                <Trash2 className="size-4" /> Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground text-xs">
        Blocked addresses are refused on sign-in, uploads, every form action and every API call
        (changes apply within 30 seconds). For a permanent network-level block on all pages, add the
        address to the <code>BLOCKED_IPS</code> environment variable as well.
      </p>
    </div>
  );
}
