"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { PROOF_INTAKE_MAX_BYTES, PROOF_MAX_BYTES } from "@/lib/domain/proof";

type Envelope = { ok: true } | { ok: false; error: { title: string; description: string } };

/** Lets an applicant attach a photo or PDF of their student ID for the reviewer. */
export function ProofUpload({ current }: { current: { name: string } | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (isPdf && file.size > PROOF_MAX_BYTES) {
      setError("PDF files must be 2 MB or smaller. Choose a smaller PDF or upload a photo.");
      return;
    }
    if (!isPdf && file.size > PROOF_INTAKE_MAX_BYTES) {
      setError("That photo is larger than 15 MB. Choose a smaller image.");
      return;
    }
    start(async () => {
      const body = new FormData();
      body.set("file", file);
      try {
        const res = await fetch("/api/registration/proof", { method: "POST", body });
        const json = (await res.json()) as Envelope;
        if (!json.ok) {
          setError(json.error.description);
          return;
        }
        toast.success("Proof added. The reviewer will see it with your request.");
        router.refresh();
      } catch {
        setError("We couldn't upload that file. Check your connection and try again.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
          {current ? <FileCheck2 className="size-4" /> : <Upload className="size-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">
            {current ? "Proof attached" : "Add proof of your student ID"}
          </p>
          <p className="text-muted-foreground text-xs">
            {current ? (
              <span className="num break-all">{current.name}</span>
            ) : (
              "A clear photo or PDF of your student ID or admission slip helps the reviewer approve you faster."
            )}{" "}
            Only the admins who review registrations can see it, and it is deleted once they decide.
          </p>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="sr-only"
        aria-label="Proof of student ID"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => input.current?.click()}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {current ? "Replace file" : "Choose file"}
        </Button>
        <span className="text-muted-foreground text-xs">
          JPG, PNG, WebP (optimised to 2 MB max) or PDF up to 2 MB
        </span>
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
