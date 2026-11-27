import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { can } from "@eee/rbac";

import { writeAudit } from "@/features/audit/audit.repo";
import {
  EXPORT_KEYS,
  EXPORTABLE,
  iterateCollection,
  toCsvLine,
  type ExportKey,
} from "@/features/system/export";
import { getViewer } from "@/lib/auth/session";
import { fail } from "@/lib/errors/action-result";

const query = z.object({
  collection: z.enum(EXPORT_KEYS as [ExportKey, ...ExportKey[]]),
  format: z.enum(["json", "csv"]).default("json"),
});

export const dynamic = "force-dynamic";

/** Streams a collection as JSON lines or CSV. Masteradmin only; every export is audited. */
export async function GET(req: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json(fail("unauthenticated"), { status: 401 });
  if (!can(viewer.role, "data:export"))
    return NextResponse.json(fail("forbidden"), { status: 403 });
  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams.entries()));
  if (!parsed.success) return NextResponse.json(fail("validation"), { status: 400 });
  const { collection, format } = parsed.data;

  await writeAudit({
    actor: viewer,
    action: "data.export",
    targetType: "collection",
    targetId: collection,
    targetLabel: EXPORTABLE[collection].label,
    diff: { format },
  });

  const encoder = new TextEncoder();
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `eee-${collection}-${stamp}.${format === "csv" ? "csv" : "jsonl"}`;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        let cols: string[] | null = null;
        for await (const row of iterateCollection(collection)) {
          if (format === "csv") {
            if (!cols) {
              cols = Object.keys(row);
              controller.enqueue(encoder.encode(cols.join(",") + "\n"));
            }
            controller.enqueue(encoder.encode(toCsvLine(cols, row)));
          } else {
            controller.enqueue(encoder.encode(JSON.stringify(row) + "\n"));
          }
        }
        if (format === "csv" && !cols) controller.enqueue(encoder.encode("\n"));
      } catch (e) {
        console.error("[export] failed", e);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type":
        format === "csv" ? "text/csv; charset=utf-8" : "application/x-ndjson; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}
