"use client";

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StringListField({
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
  const rows = list.length > 0 ? list : [""];

  function setAt(index: number, nextValue: string) {
    const next = [...rows];
    next[index] = nextValue;
    onChange(next);
  }

  function removeAt(index: number) {
    const next = rows.filter((_, idx) => idx !== index);
    onChange(next.length > 0 ? next : []);
  }

  function addRow() {
    if (rows.length >= max) return;
    onChange([...rows, ""]);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <Label>{label}</Label>
        {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((value, i) => (
          <li key={i} className="flex items-center gap-2">
            <Input
              value={value}
              maxLength={maxLength}
              placeholder={placeholder}
              disabled={disabled}
              className="w-full"
              onChange={(e) => setAt(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (value.trim() && rows.length < max) addRow();
                }
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={disabled || (rows.length === 1 && !value)}
              aria-label={`Remove ${label.toLowerCase()} item ${i + 1}`}
              onClick={() => removeAt(i)}
            >
              <Trash2 className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
      {rows.length < max ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={disabled}
          onClick={addRow}
        >
          <Plus className="size-4" /> {addLabel}
        </Button>
      ) : null}
    </div>
  );
}
