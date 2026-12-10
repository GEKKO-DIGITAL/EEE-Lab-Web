"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Loader2, MailPlus, Undo2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { atLeast, ROLE_LABEL, type Role } from "@eee/rbac";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createInviteAction, revokeInviteAction } from "@/features/invites/actions";
import { applyFieldErrors } from "@/lib/forms";
import { formatDate, formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { InviteRow } from "@/app/api/admin/invites/route";

// Invites UI is route-disabled with teacher/superadmin product roles; keep the full
// dormant role list so the panel still typechecks when re-enabled.
const INVITE_ROLES = ["teacher", "admin", "superadmin"] as const;
const schema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  role: z.enum(INVITE_ROLES),
  note: z.string().trim().max(600),
});
type FormValues = z.infer<typeof schema>;

const STATUS_TONE: Record<InviteRow["status"], string> = {
  open: "open",
  used: "approved",
  revoked: "rejected",
  expired: "archived",
};

export function InvitesPanel({ viewerRole }: { viewerRole: Role }) {
  const [open, setOpen] = useState(false);
  const params = useMemo(() => ({}), []);
  const columns = useMemo<ColumnDef<InviteRow, unknown>[]>(
    () => [
      {
        id: "email",
        header: "Invitee",
        accessorFn: (r) => r.email,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[10rem] sm:max-w-xs">
            <p className="truncate font-medium">{row.original.email}</p>
            {row.original.note ? (
              <p className="text-muted-foreground truncate text-xs">{row.original.note}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: "role",
        header: "Role",
        accessorFn: (r) => r.role,
        cell: ({ row }) => ROLE_LABEL[row.original.role],
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => (
          <StatusPill status={STATUS_TONE[row.original.status]} label={row.original.status} />
        ),
      },
      {
        id: "by",
        header: "Invited by",
        accessorFn: (r) => r.invitedByName,
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "expires",
        header: "Expires",
        accessorFn: (r) => r.expiresAt,
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {row.original.status === "open"
              ? formatRelative(row.original.expiresAt)
              : formatDate(row.original.expiresAt)}
          </span>
        ),
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) =>
          row.original.status === "open" ? (
            <ConfirmAction
              action={() => revokeInviteAction(row.original.id)}
              title="Revoke this invite?"
              description={`${row.original.email} will no longer be able to use the link.`}
              confirmLabel="Revoke"
              successMessage="Invite revoked"
              invalidate={[["admin", "invites"]]}
              variant="ghost"
              size="sm"
            >
              <Undo2 className="size-4" /> Revoke
            </ConfirmAction>
          ) : null,
      },
    ],
    [],
  );

  return (
    <>
      <AdminTable<InviteRow>
        queryKey={keys.admin.invites(params)}
        path="/api/admin/invites"
        params={params}
        columns={columns}
        emptyMessage="No invites sent yet."
        toolbar={
          <div className="flex justify-end">
            <Button onClick={() => setOpen(true)} className="press">
              <MailPlus className="size-4" /> New invite
            </Button>
          </div>
        }
      />
      {open ? <InviteDialog viewerRole={viewerRole} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function InviteDialog({ viewerRole, onClose }: { viewerRole: Role; onClose: () => void }) {
  const roles = INVITE_ROLES.filter((r) => !atLeast(r, viewerRole));
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", role: roles[0] ?? "teacher", note: "" },
  });
  const [person, setPerson] = useState<PickedPerson[]>([]);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ url: string; email: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const qc = useQueryClient();
  const router = useRouter();

  function submit(values: FormValues) {
    start(async () => {
      const res = await createInviteAction({
        ...values,
        personId: person[0]?.id ?? null,
        note: values.note || "",
      });
      if (res.ok) {
        setResult({ url: res.data.url, email: res.data.email });
        void qc.invalidateQueries({ queryKey: ["admin", "invites"] });
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        if (!res.error.fieldErrors)
          toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  async function copy() {
    if (!result) return;
    await navigator.clipboard.writeText(result.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {result ? (
          <>
            <DialogHeader>
              <DialogTitle>Invite ready</DialogTitle>
              <DialogDescription>
                Send this link to {result.email}. It works once and expires in 7 days. For security
                it's shown only now — if you lose it, revoke and create a new one.
              </DialogDescription>
            </DialogHeader>
            <div className="bg-muted/40 flex items-center gap-2 rounded-lg border p-2">
              <code className="block min-w-0 flex-1 truncate text-xs">{result.url}</code>
              <Button size="sm" variant="outline" onClick={() => void copy()}>
                {copied ? <Check className="text-success size-4" /> : <Copy className="size-4" />}{" "}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <DialogFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-5">
              <DialogHeader>
                <DialogTitle>Invite staff</DialogTitle>
                <DialogDescription>
                  Teachers and administrators join by invitation only. Optionally link the invite to
                  an existing faculty profile.
                </DialogDescription>
              </DialogHeader>
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="off"
                        placeholder="name@university.edu"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Role</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {roles.map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex flex-col gap-2">
                <FormLabel>Supervisor profile (optional)</FormLabel>
                <PersonPicker
                  type="teacher"
                  value={person}
                  onChange={setPerson}
                  placeholder="Search faculty by name"
                />
              </div>
              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Internal note</FormLabel>
                    <FormControl>
                      <Textarea rows={2} maxLength={600} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending} className="press">
                  {pending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <MailPlus className="size-4" />
                  )}{" "}
                  Create invite
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
