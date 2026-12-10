"use client";

import { Plus, Trash2 } from "lucide-react";

import { PaginationBar } from "@/components/shared/pagination-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useClientTablePage } from "@/features/people/components/use-client-table-page";

/**
 * Compact editable string list for My Profile academic fields.
 * Keeps long lists scannable without stacking full field cards.
 */
export function ProfileListTable({
  label,
  description,
  values,
  onChange,
  placeholder,
  addLabel = "Add more",
  max = 50,
  maxLength = 300,
  disabled,
}: {
  label: string;
  description?: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  addLabel?: string;
  max?: number;
  maxLength?: number;
  disabled?: boolean;
}) {
  const list = Array.isArray(values)
    ? values
    : typeof values === "string" && (values as string).trim()
      ? (values as string)
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  const rows = list.length > 0 ? list : [];
  const page = useClientTablePage(rows, 10);

  function setAt(absoluteIndex: number, nextValue: string) {
    const next = [...rows];
    next[absoluteIndex] = nextValue;
    onChange(next);
  }

  function removeAt(absoluteIndex: number) {
    onChange(rows.filter((_, idx) => idx !== absoluteIndex));
  }

  function addRow() {
    if (rows.length >= max) return;
    const next = [...rows, ""];
    onChange(next);
    page.goToLastOf(next.length);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <Label>{label}</Label>
        {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      </div>

      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-3 text-xs">
          Nothing added yet.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.pageItems.map((value, localIndex) => {
                  const index = page.start + localIndex;
                  return (
                    <TableRow key={`row-${index}`}>
                      <TableCell className="num text-muted-foreground align-middle text-xs">
                        {index + 1}
                      </TableCell>
                      <TableCell className="min-w-[16rem] p-2">
                        <Input
                          value={value}
                          maxLength={maxLength}
                          disabled={disabled}
                          placeholder={placeholder}
                          className="h-9"
                          onChange={(e) => setAt(index, e.target.value)}
                        />
                      </TableCell>
                      <TableCell className="p-2 align-middle">
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive"
                          disabled={disabled}
                          aria-label={`Remove ${label} item ${index + 1}`}
                          onClick={() => removeAt(index)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {rows.length > page.pageSize || page.pageIndex > 0 ? (
            <PaginationBar
              pageIndex={page.pageIndex}
              pageSize={page.pageSize}
              range={page.range}
              hasPrev={page.hasPrev}
              hasNext={page.hasNext}
              onPrev={page.goPrev}
              onNext={page.goNext}
              onPageSize={page.setPageSize}
            />
          ) : null}
        </>
      )}

      {rows.length < max ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full sm:w-fit"
          disabled={disabled}
          onClick={addRow}
        >
          <Plus className="size-4" /> {addLabel}
        </Button>
      ) : null}
    </div>
  );
}
