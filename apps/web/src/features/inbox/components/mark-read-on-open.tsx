"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import { markMessageReadAction } from "@/features/inbox/actions";

/** Marks a message read when its page is opened (renders nothing). */
export function MarkReadOnOpen({ id }: { id: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  useEffect(() => {
    void markMessageReadAction({ id, read: true }).then((r) => {
      if (r.ok) {
        void qc.invalidateQueries({ queryKey: ["admin", "inbox"] });
        router.refresh();
      }
    });
  }, [id, qc, router]);
  return null;
}
