"use client";

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const MAX = 3;

export function ContactListFields({
  emails,
  phones,
  onEmailsChange,
  onPhonesChange,
  disabled,
  className,
}: {
  emails: string[];
  phones: string[];
  onEmailsChange: (next: string[]) => void;
  onPhonesChange: (next: string[]) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-5 sm:grid-cols-2", className)}>
      <ListBlock
        label="Emails"
        hint="Up to 3. Shown on the public profile beside institutional email."
        type="email"
        values={emails}
        placeholder="name@gmail.com"
        disabled={disabled}
        onChange={onEmailsChange}
      />
      <ListBlock
        label="Phone numbers"
        hint="Up to 3. Shown on the public profile."
        type="tel"
        values={phones}
        placeholder="+880 1712-345678"
        disabled={disabled}
        onChange={onPhonesChange}
      />
    </div>
  );
}

function ListBlock({
  label,
  hint,
  type,
  values,
  placeholder,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  type: "email" | "tel";
  values: string[];
  placeholder: string;
  disabled?: boolean;
  onChange: (next: string[]) => void;
}) {
  const rows = values.length > 0 ? values : [""];
  function setAt(i: number, v: string) {
    const next = [...rows];
    next[i] = v;
    onChange(next);
  }
  function removeAt(i: number) {
    const next = rows.filter((_, idx) => idx !== i);
    onChange(next.length > 0 ? next : []);
  }
  function add() {
    if (rows.length >= MAX) return;
    onChange([...rows, ""]);
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <Label>{label}</Label>
        <p className="text-muted-foreground text-xs">{hint}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((value, i) => (
          <li key={i} className="flex gap-2">
            <Input
              type={type}
              value={value}
              placeholder={placeholder}
              disabled={disabled}
              autoComplete={type === "email" ? "email" : "tel"}
              className="w-full"
              onChange={(e) => setAt(i, e.target.value)}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={disabled || (rows.length === 1 && !value)}
              aria-label={`Remove ${label.slice(0, -1).toLowerCase()} ${i + 1}`}
              onClick={() => removeAt(i)}
            >
              <Trash2 className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
      {rows.length < MAX ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={disabled}
          onClick={add}
        >
          <Plus className="size-4" /> Add another
        </Button>
      ) : null}
    </div>
  );
}
