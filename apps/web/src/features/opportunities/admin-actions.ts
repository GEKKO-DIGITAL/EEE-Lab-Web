"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { opportunityToSearchDoc } from "@eee/search";
import { opportunityInput, opportunityStatus, type Opportunity } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { buildOpportunityDoc } from "@/lib/domain/content";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";

import {
  deleteOpportunity,
  getOpportunity,
  saveOpportunity,
  updateOpportunity,
} from "./opportunities.repo";

const id = z.string().min(1);

function invalidate(oid: string) {
  revalidatePath("/portal/opportunities");
  revalidatePath(`/portal/opportunities/${oid}`);
  revalidatePath("/portal/admin/opportunities");
}

export async function moderateOpportunityAction(raw: unknown) {
  return safeAction("opportunities.moderate", async () => {
    const actor = await requirePermission("opportunities:moderate");
    const { id: oid, status } = z.object({ id, status: opportunityStatus }).parse(raw);
    const opp = await getOpportunity(oid);
    if (!opp) throw new AppError("not-found", "Opportunity");
    if (opp.status === status) return;
    await updateOpportunity(oid, { status });
    const now = new Date().toISOString();
    await upsertSearchDoc(opportunityToSearchDoc({ ...opp, status }, now), `opportunity_${oid}`);
    const verb =
      status === "published"
        ? "approve"
        : status === "rejected"
          ? "reject"
          : status === "closed"
            ? "close"
            : "reopen";
    await writeAudit({
      actor,
      action: `opportunity.${verb}`,
      targetType: "opportunity",
      targetId: oid,
      targetLabel: opp.title,
      diff: { from: opp.status, to: status },
      ...(await requestMeta()),
    });
    invalidate(oid);
  });
}

export async function editOpportunityAction(raw: unknown) {
  return safeAction("opportunities.edit", async () => {
    const actor = await requirePermission("opportunities:moderate");
    const { id: oid, data } = z.object({ id, data: opportunityInput }).parse(raw);
    const existing = await getOpportunity(oid);
    if (!existing) throw new AppError("not-found", "Opportunity");
    const now = new Date().toISOString();
    const doc: Opportunity = buildOpportunityDoc(data, {
      now,
      by: actor.uid,
      postedBy: existing.postedBy,
      existing,
    });
    await saveOpportunity(doc);
    await upsertSearchDoc(opportunityToSearchDoc(doc, now), `opportunity_${oid}`);
    await writeAudit({
      actor,
      action: "opportunity.update",
      targetType: "opportunity",
      targetId: oid,
      targetLabel: doc.title,
      ...(await requestMeta()),
    });
    invalidate(oid);
  });
}

export async function deleteOpportunityAction(raw: unknown) {
  return safeAction("opportunities.delete", async () => {
    const actor = await requirePermission("opportunities:moderate");
    const { id: oid } = z.object({ id }).parse(raw);
    const opp = await getOpportunity(oid);
    if (!opp) throw new AppError("not-found", "Opportunity");
    await deleteOpportunity(oid);
    await upsertSearchDoc(null, `opportunity_${oid}`);
    await writeAudit({
      actor,
      action: "opportunity.delete",
      targetType: "opportunity",
      targetId: oid,
      targetLabel: opp.title,
      ...(await requestMeta()),
    });
    invalidate(oid);
  });
}
