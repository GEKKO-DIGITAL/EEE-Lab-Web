import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { can } from "@eee/rbac";

import { writeAudit } from "@/features/audit/audit.repo";
import {
  EXPORT_KEYS,
  EXPORTABLE,
  iterateCollection,
  toCsvHeader,
  toCsvLine,
  type ExportKey,
} from "@/features/system/export";
import { getCurrentUser } from "@/lib/auth/session";
import { fail } from "@/lib/errors/action-result";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { enforceIpBlocklist } from "@/lib/security/ip-blocklist";

const query = z
  .object({
    collection: z.enum(EXPORT_KEYS as [ExportKey, ...ExportKey[]]),
    format: z.enum(["json", "csv"]).default("json"),
  })
  .strict();

export const dynamic = "force-dynamic";

/** Streams a collection as JSON lines or CSV. Masteradmin only; every export is audited. */
export async function GET(req: NextRequest) {
  const blocked = await enforceIpBlocklist(req);
  if (blocked) return blocked;
  // DB-verified session: suspended/demoted/revoked admins are rejected immediately.
  const user = await getCurrentUser();
  if (!user) return NextResponse.json(fail("unauthenticated"), { status: 401 });
  if (user.status !== "active" || !can(user.role, "data:export"))
    return NextResponse.json(fail("forbidden"), { status: 403 });
  const limited = await enforceRateLimit(req, "export", `export:${user.uid}`);
  if (limited) return limited;
  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams.entries()));
  if (!parsed.success) return NextResponse.json(fail("validation"), { status: 400 });
  const { collection, format } = parsed.data;

  await writeAudit({
    actor: user,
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
              controller.enqueue(encoder.encode(toCsvHeader(cols)));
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
      "x-content-type-options": "nosniff",
    },
  });
}
