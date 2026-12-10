"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { parseAsString, parseAsStringEnum, useQueryStates } from "nuqs";
import { Ban, KeyRound, Link2, Loader2, MoreHorizontal, ShieldCheck, UserCog } from "lucide-react";
import { toast } from "sonner";

import {
  assignableRoles,
  can,
  outranks,
  ENABLED_ROLES,
  ROLE_LABEL,
  ROLES,
  type Role,
} from "@eee/rbac";

import { AdminTable } from "@/components/admin/admin-table";
import type { ColumnDef } from "@/components/admin/data-table";
import { FilterChips } from "@/components/shared/filter-chips";
import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { SearchInput } from "@/components/shared/search-input";
import { StatusPill } from "@/components/shared/status-pill";
import { ProfileIcon, profileKindOf } from "@/components/eee/profile-icon";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  changeRoleAction,
  linkAccountPersonAction,
  revokeSessionsAction,
  setAccountStatusAction,
} from "@/features/accounts/actions";
import type { AccountRow } from "@/features/auth/users.repo";
import { formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";

const STATUS = ["active", "pending", "suspended", "rejected"] as const;
type Dialogs = { kind: "role" | "suspend" | "link"; row: AccountRow } | null;

export function AccountsTable({ viewerRole }: { viewerRole: Role }) {
  const [filters, setFilters] = useQueryStates({
    role: parseAsStringEnum([...ROLES]),
    status: parseAsStringEnum([...STATUS]),
    email: parseAsString.withDefault(""),
  });
  const [dialog, setDialog] = useState<Dialogs>(null);
  const params = useMemo(
    () => ({ role: filters.role, status: filters.status, email: filters.email || null }),
    [filters],
  );
  const queryKey = keys.admin.accounts(params);
  const qc = useQueryClient();
  const router = useRouter();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "accounts"] });
    void qc.invalidateQueries({ queryKey: ["admin", "table", "people"] });
    router.refresh();
  };

  const columns = useMemo<ColumnDef<AccountRow, unknown>[]>(
    () => [
      {
        id: "name",
        header: "Account",
        accessorFn: (r) => r.displayName,
        cell: ({ row }) => (
          <div className="flex max-w-[11rem] items-center gap-3 sm:max-w-none">
            <ProfileIcon kind={profileKindOf(row.original.role)} size="sm" />
            <div className="min-w-0">
              <p className="truncate font-medium">{row.original.displayName}</p>
              <p className="text-muted-foreground truncate text-xs">{row.original.email}</p>
            </div>
          </div>
        ),
      },
      {
        id: "role",
        header: "Role",
        accessorFn: (r) => r.role,
        cell: ({ row }) => <span className="text-sm">{ROLE_LABEL[row.original.role]}</span>,
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: "profile",
        header: "Profile",
        enableSorting: false,
        cell: ({ row }) =>
          row.original.personId ? (
            <span className="text-success inline-flex items-center gap-1 text-xs">Linked</span>
          ) : (
            <span className="text-muted-foreground text-xs">Not linked</span>
          ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "lastLogin",
        header: "Last sign-in",
        accessorFn: (r) => r.lastLoginAt,
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {row.original.lastLoginAt ? formatRelative(row.original.lastLoginAt) : "—"}
          </span>
        ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => (
          <RowMenu
            row={row.original}
            viewerRole={viewerRole}
            onOpen={(kind) => setDialog({ kind, row: row.original })}
            onDone={refresh}
          />
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewerRole],
  );

  return (
    <>
      <AdminTable<AccountRow>
        queryKey={queryKey}
        path="/api/admin/accounts"
        params={params}
        columns={columns}
        emptyMessage="No accounts match these filters."
        toolbar={
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={filters.email}
                onChange={(v) => void setFilters({ email: v || null })}
                placeholder="Exact email address"
                className="w-full sm:w-72"
              />
              <Select
                value={filters.role ?? "all"}
                onValueChange={(v) => void setFilters({ role: v === "all" ? null : (v as Role) })}
              >
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Any role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any role</SelectItem>
                  {ENABLED_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <FilterChips
              value={filters.status ?? ""}
              onChange={(v) =>
                void setFilters({ status: v === "" ? null : (v as (typeof STATUS)[number]) })
              }
              options={STATUS.map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) }))}
              allLabel="Any status"
            />
          </div>
        }
      />
      {dialog?.kind === "role" ? (
        <RoleDialog
          row={dialog.row}
          viewerRole={viewerRole}
          onClose={() => setDialog(null)}
          onDone={refresh}
        />
      ) : null}
      {dialog?.kind === "suspend" ? (
        <SuspendDialog row={dialog.row} onClose={() => setDialog(null)} onDone={refresh} />
      ) : null}
      {dialog?.kind === "link" ? (
        <LinkDialog row={dialog.row} onClose={() => setDialog(null)} onDone={refresh} />
      ) : null}
    </>
  );
}

function RowMenu({
  row,
  viewerRole,
  onOpen,
  onDone,
}: {
  row: AccountRow;
  viewerRole: Role;
  onOpen: (k: "role" | "suspend" | "link") => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const self = row.self;
  const ranks = outranks(viewerRole, row.role) && !self;
  const canRole = ranks && can(viewerRole, "accounts:assign-member-role");
  const canSuspend = ranks && can(viewerRole, "accounts:suspend");
  const canRevoke = ranks && can(viewerRole, "accounts:revoke-sessions");
  const canLink = ranks && can(viewerRole, "accounts:assign-member-role") && row.role !== "pending";
  if (!canRole && !canSuspend && !canRevoke && !canLink) return null;

  async function reinstate() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await setAccountStatusAction({ uid: row.uid, status: "active" });
      if (res.ok) {
        toast.success("Account reinstated");
        onDone();
      } else toast.error(res.error.title, { description: res.error.description });
    } catch {
      toast.error("Could not reinstate account");
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await revokeSessionsAction({ uid: row.uid });
      if (res.ok) toast.success("Signed out of all devices");
      else toast.error(res.error.title, { description: res.error.description });
    } catch {
      toast.error("Could not revoke sessions");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Account actions"
          disabled={busy}
          data-no-row
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <MoreHorizontal className="size-4" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="text-muted-foreground truncate text-xs font-normal">
          {row.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {canRole ? (
          <DropdownMenuItem onSelect={() => onOpen("role")}>
            <UserCog className="size-4" /> Change role
          </DropdownMenuItem>
        ) : null}
        {canLink ? (
          <DropdownMenuItem onSelect={() => onOpen("link")}>
            <Link2 className="size-4" />{" "}
            {row.personId ? "Change linked profile" : "Link directory profile"}
          </DropdownMenuItem>
        ) : null}
        {canRevoke ? (
          <DropdownMenuItem onSelect={() => void revoke()}>
            <KeyRound className="size-4" /> Sign out everywhere
          </DropdownMenuItem>
        ) : null}
        {canSuspend ? (
          <>
            <DropdownMenuSeparator />
            {row.status === "suspended" ? (
              <DropdownMenuItem onSelect={() => void reinstate()}>
                <ShieldCheck className="size-4" /> Reinstate
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem variant="destructive" onSelect={() => onOpen("suspend")}>
                <Ban className="size-4" /> Suspend
              </DropdownMenuItem>
            )}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function useRun(onDone: () => void, onClose: () => void) {
  const [pending, setPending] = useState(false);
  return {
    pending,
    run: async (
      fn: () => Promise<{ ok: boolean; error?: { title: string; description?: string } }>,
      success: string,
    ) => {
      setPending(true);
      try {
        const res = await fn();
        if (res.ok) {
          toast.success(success);
          onDone();
          onClose();
        } else {
          toast.error(res.error?.title ?? "Something went wrong", {
            description: res.error?.description,
          });
        }
      } catch {
        toast.error("Something went wrong", {
          description: "Check your connection and try again.",
        });
      } finally {
        setPending(false);
      }
    },
  };
}

function RoleDialog({
  row,
  viewerRole,
  onClose,
  onDone,
}: {
  row: AccountRow;
  viewerRole: Role;
  onClose: () => void;
  onDone: () => void;
}) {
  const options = assignableRoles(viewerRole) as readonly Role[];
  const [role, setRole] = useState<Role>(options.includes(row.role) ? row.role : options[0]!);
  const { pending, run } = useRun(onDone, onClose);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change role for {row.displayName}</DialogTitle>
          <DialogDescription>
            They'll be signed out and get the new role on their next sign-in.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label>New role</Label>
          <Select value={role} onValueChange={(v) => setRole(v as Role)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={() =>
              void run(
                () => changeRoleAction({ uid: row.uid, role }),
                `Role updated to ${ROLE_LABEL[role]}`,
              )
            }
            disabled={pending || role === row.role}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Update role
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SuspendDialog({
  row,
  onClose,
  onDone,
}: {
  row: AccountRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const { pending, run } = useRun(onDone, onClose);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Suspend {row.displayName}?</DialogTitle>
          <DialogDescription>
            They'll be signed out immediately and blocked from signing in until reinstated. Their
            public profile stays visible.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="suspend-reason">Internal note (optional)</Label>
          <Textarea
            id="suspend-reason"
            rows={3}
            maxLength={600}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() =>
              void run(
                () => setAccountStatusAction({ uid: row.uid, status: "suspended", reason }),
                "Account suspended",
              )
            }
            disabled={pending}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Suspend
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinkDialog({
  row,
  onClose,
  onDone,
}: {
  row: AccountRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const [picked, setPicked] = useState<PickedPerson[]>([]);
  const { pending, run } = useRun(onDone, onClose);
  const type =
    row.role === "teacher" ||
    row.role === "admin" ||
    row.role === "superadmin" ||
    row.role === "masteradmin"
      ? "teacher"
      : row.role === "alumni"
        ? "alumni"
        : "student";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Link a directory profile</DialogTitle>
          <DialogDescription>
            Connect {row.displayName}'s account to their public profile so they can edit it and
            appear with the correct name, ID and batch.
          </DialogDescription>
        </DialogHeader>
        <PersonPicker
          type={type}
          value={picked}
          onChange={setPicked}
          placeholder="Search by name or student ID"
        />
        <DialogFooter className="sm:justify-between">
          {row.personId ? (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() =>
                void run(
                  () => linkAccountPersonAction({ uid: row.uid, personId: null }),
                  "Profile unlinked",
                )
              }
              disabled={pending}
            >
              Unlink current
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button
              onClick={() =>
                void run(
                  () => linkAccountPersonAction({ uid: row.uid, personId: picked[0]!.id }),
                  "Profile linked",
                )
              }
              disabled={pending || picked.length === 0}
            >
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              Link
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
