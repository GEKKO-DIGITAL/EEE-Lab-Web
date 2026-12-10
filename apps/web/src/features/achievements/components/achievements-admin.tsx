"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { ACHIEVEMENT_KIND_LABEL, achievementKind } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { deleteAchievementAction, saveAchievementAction } from "@/features/achievements/actions";
import { applyFieldErrors } from "@/lib/forms";
import { joinNames } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { AchievementAdminRow } from "@/app/api/admin/achievements/route";

const schema = z.object({
  title: z.string().trim().min(3, "Add a title").max(200),
  kind: achievementKind,
  year: z.number().int().min(1950).max(2100),
  awardedBy: z.string().trim().max(160),
  description: z.string().trim().max(600),
  amount: z
    .string()
    .trim()
    .regex(/^\d*(\.\d+)?$/, "Numbers only"),
  link: z.string().trim().url("Enter a full URL").or(z.literal("")),
  featured: z.boolean(),
  published: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function AchievementsAdmin() {
  const params = useMemo(() => ({}), []);
  const [editing, setEditing] = useState<AchievementAdminRow | "new" | null>(null);
  const columns = useMemo<ColumnDef<AchievementAdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Achievement",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[11rem] sm:max-w-md md:max-w-xl">
            <p className="flex items-center gap-1.5 font-medium">
              {row.original.featured ? (
                <Star className="fill-warning text-warning size-3.5 shrink-0" />
              ) : null}
              <span className="truncate">{row.original.title}</span>
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {ACHIEVEMENT_KIND_LABEL[row.original.kind]}
              {row.original.awardedBy ? ` · ${row.original.awardedBy}` : ""} ·{" "}
              {joinNames(
                row.original.recipients.map((r) => r.name),
                2,
              ) || "No recipients"}
            </p>
          </div>
        ),
      },
      {
        id: "year",
        header: "Year",
        accessorFn: (r) => r.year,
        cell: ({ row }) => <span className="num">{row.original.year}</span>,
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setEditing(row.original)}
              aria-label="Edit"
              data-no-row
            >
              <Pencil className="size-4" />
            </Button>
            <ConfirmAction
              action={() => deleteAchievementAction({ id: row.original.id })}
              title="Delete this achievement?"
              confirmLabel="Delete"
              successMessage="Deleted"
              invalidate={[["admin", "table", "achievements"]]}
              variant="ghost"
              size="icon-sm"
            >
              <Trash2 className="text-muted-foreground size-4" />
            </ConfirmAction>
          </div>
        ),
      },
    ],
    [],
  );
  return (
    <>
      <AdminTable<AchievementAdminRow>
        queryKey={keys.admin.table("achievements", params)}
        path="/api/admin/achievements"
        params={params}
        columns={columns}
        onRowClick={(r) => setEditing(r)}
        emptyMessage="No achievements recorded yet."
        toolbar={
          <div className="flex justify-end">
            <Button onClick={() => setEditing("new")} className="press">
              <Plus className="size-4" /> Add achievement
            </Button>
          </div>
        }
      />
      {editing ? (
        <AchievementDialog
          item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

function AchievementDialog({
  item,
  onClose,
}: {
  item: AchievementAdminRow | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [recipients, setRecipients] = useState<PickedPerson[]>(
    item?.recipients.map((r) => ({ id: r.personId, name: r.name })) ?? [],
  );
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: item?.title ?? "",
      kind: item?.kind ?? "award",
      year: item?.year ?? new Date().getFullYear(),
      awardedBy: item?.awardedBy ?? "",
      description: "",
      amount: "",
      link: "",
      featured: item?.featured ?? false,
      published: item ? item.status === "published" : true,
    },
  });

  function onSubmit(v: Values) {
    start(async () => {
      const res = await saveAchievementAction({
        id: item?.id ?? null,
        status: v.published ? "published" : "draft",
        data: {
          title: v.title,
          kind: v.kind,
          year: v.year,
          awardedBy: v.awardedBy,
          description: v.description,
          amount: v.amount ? Number(v.amount) : null,
          link: v.link,
          featured: v.featured,
          recipientIds: recipients.map((r) => r.id),
        },
      });
      if (res.ok) {
        toast.success(item ? "Achievement updated" : "Achievement added");
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["admin", "table", "achievements"] }),
          qc.invalidateQueries({ queryKey: ["search"] }),
        ]);
        router.refresh();
        onClose();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
            <DialogHeader>
              <DialogTitle>{item ? "Edit achievement" : "Add achievement"}</DialogTitle>
              <DialogDescription>
                Awards, grants and recognitions appear on the public Achievements page and on each
                recipient's profile.
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kind</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {achievementKind.options.map((k) => (
                          <SelectItem key={k} value={k}>
                            {ACHIEVEMENT_KIND_LABEL[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="year"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Year</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        className="num"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={Number.isFinite(field.value) ? field.value : ""}
                        onChange={(e) => field.onChange(e.target.valueAsNumber)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amount (BDT)</FormLabel>
                    <FormControl>
                      <Input
                        inputMode="decimal"
                        className="num"
                        placeholder="Optional"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="awardedBy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Awarded by</FormLabel>
                  <FormControl>
                    <Input placeholder="IEEE Bangladesh Section" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-col gap-2">
              <FormLabel>Recipients</FormLabel>
              <PersonPicker
                type="student"
                value={recipients}
                onChange={setRecipients}
                multiple
                max={12}
                placeholder="Search by name or student ID"
              />
              <p className="text-muted-foreground text-xs">
                Searches students; switch the directory section in the picker for faculty or alumni.
              </p>
            </div>
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="link"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Link</FormLabel>
                  <FormControl>
                    <Input type="url" placeholder="https://" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-wrap gap-6">
              <FormField
                control={form.control}
                name="published"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(v) => field.onChange(v === true)}
                      />
                    </FormControl>
                    <FormLabel className="font-normal">Published</FormLabel>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="featured"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(v) => field.onChange(v === true)}
                      />
                    </FormControl>
                    <FormLabel className="font-normal">Feature on landing page</FormLabel>
                  </FormItem>
                )}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending} className="press">
                {pending ? <Loader2 className="size-4 animate-spin" /> : null}{" "}
                {item ? "Save" : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
