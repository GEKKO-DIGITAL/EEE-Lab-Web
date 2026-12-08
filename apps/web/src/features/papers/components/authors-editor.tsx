"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import type { PersonType } from "@eee/schemas";

import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type AuthorRow = {
  key: string;
  personId: string | null;
  name: string;
  corresponding: boolean;
};

let seq = 0;
const key = () => `a${Date.now().toString(36)}${(seq++).toString(36)}`;
export const newAuthor = (init: Partial<AuthorRow>): AuthorRow => ({
  key: key(),
  personId: null,
  name: "",
  corresponding: false,
  ...init,
});

/** Ordered author list: pick from the directory or type an external name. */
export function AuthorsEditor({
  value,
  onChange,
  disabled,
}: {
  value: AuthorRow[];
  onChange: (v: AuthorRow[]) => void;
  disabled?: boolean;
}) {
  const [pickType, setPickType] = useState<PersonType>("teacher");
  const [external, setExternal] = useState("");

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const addPicked = (picked: PickedPerson[]) => {
    const p = picked[0];
    if (!p || value.some((a) => a.personId === p.id)) return;
    onChange([...value, newAuthor({ personId: p.id, name: p.name })]);
  };
  const addExternal = () => {
    const name = external.trim();
    if (!name) return;
    onChange([...value, newAuthor({ name })]);
    setExternal("");
  };

  return (
    <div className="flex flex-col gap-3">
      {value.length > 0 ? (
        <ol className="flex flex-col divide-y rounded-lg border">
          {value.map((a, i) => (
            <li key={a.key} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="num text-muted-foreground w-5 text-xs">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">
                {a.name}
                <span
                  className={cn(
                    "ml-2 rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide",
                    a.personId ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {a.personId ? "Member" : "External"}
                </span>
              </span>
              <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <Checkbox
                  checked={a.corresponding}
                  disabled={disabled}
                  onCheckedChange={(v) =>
                    onChange(
                      value.map((x) => (x.key === a.key ? { ...x, corresponding: v === true } : x)),
                    )
                  }
                />
                Corresponding
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => move(i, -1)}
                disabled={disabled || i === 0}
                aria-label="Move up"
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => move(i, 1)}
                disabled={disabled || i === value.length - 1}
                aria-label="Move down"
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => onChange(value.filter((x) => x.key !== a.key))}
                disabled={disabled}
                aria-label="Remove"
              >
                <X className="size-3.5" />
              </Button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground rounded-lg border border-dashed p-3 text-sm">
          No authors yet. Add at least one.
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
        <Select value={pickType} onValueChange={(v) => setPickType(v as PersonType)}>
          <SelectTrigger aria-label="Directory section">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="teacher">Supervisors</SelectItem>
            <SelectItem value="student">Students</SelectItem>
            <SelectItem value="alumni">Alumni</SelectItem>
          </SelectContent>
        </Select>
        <PersonPicker
          key={pickType}
          type={pickType}
          value={[]}
          onChange={addPicked}
          placeholder="Add an author from the directory"
          disabled={disabled}
        />
      </div>
      <div className="flex gap-2">
        <Input
          value={external}
          onChange={(e) => setExternal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addExternal();
            }
          }}
          placeholder="External co-author name"
          disabled={disabled}
        />
        <Button
          type="button"
          variant="outline"
          onClick={addExternal}
          disabled={disabled || !external.trim()}
        >
          <Plus className="size-4" /> Add
        </Button>
      </div>
    </div>
  );
}
