"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { buildTextTokens } from "@eee/search";
import {
  opportunityApplyInput,
  opportunityInput,
  type Opportunity,
  type OpportunityApplication,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { emitDirectNotification } from "@/features/notifications/emit";
import {
  applyToOpportunity,
  getOpportunity,
  saveOpportunity,
  updateOpportunity,
} from "@/features/opportunities/opportunities.repo";
import { getPersonById, toRef } from "@/features/people/people.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId } from "@/lib/ids";

const idSchema = z.string().min(3).max(64);

export async function applyToOpportunityAction(opportunityId: string, input: unknown) {
  return safeAction("opportunities.apply", async () => {
    const user = await requirePermission("opportunities:apply");
    const { message } = opportunityApplyInput.parse(input);
    const opp = await getOpportunity(idSchema.parse(opportunityId));
    if (!opp || opp.status !== "published") throw new AppError("not-found", "Opportunity");
    if (opp.deadline && new Date(opp.deadline).getTime() < Date.now())
      throw blocked("The deadline for this opportunity has passed.");
    if (opp.applyUrl || opp.applyEmail)
      throw blocked("This opportunity takes applications externally — use the link on the page.");
    const app: OpportunityApplication = {
      uid: user.uid,
      personId: user.personId,
      name: user.displayName,
      email: user.email,
      message: message?.trim() || null,
      cvPath: null,
      appliedAt: new Date().toISOString(),
    };
    await applyToOpportunity(opp.id, app);
    await writeAudit({
      actor: user,
      action: "opportunity.apply",
      targetType: "opportunity",
      targetId: opp.id,
      targetLabel: opp.title,
      ...(await requestMeta()),
    });
    if (opp.postedByUid) {
      await emitDirectNotification({
        recipientUid: opp.postedByUid,
        excludeUid: user.uid,
        type: "opportunity.application_received",
        category: "opportunity",
        title: "New opportunity application",
        body: `${user.displayName} applied to "${opp.title}".`,
        href: `/portal/opportunities/${opp.id}`,
        actorName: user.displayName,
        dedupeKey: `opportunity:apply:${opp.id}:${user.uid}`,
      });
    }
    revalidatePath(`/portal/opportunities/${opp.id}`);
    revalidatePath("/portal/opportunities");
  });
}

/** Alumni and teachers can post; it enters moderation (`review`) until an admin publishes. */
export async function postOpportunityAction(input: unknown) {
  return safeAction("opportunities.post", async () => {
    const user = await requirePermission("opportunities:post");
    const data = opportunityInput.parse(input);
    const person = user.personId ? await getPersonById(user.personId) : null;
    const db = await getDb();
    const now = db.now();
    const opp: Opportunity = {
      id: newId(),
      tenantId: "eee",
      createdAt: now,
      updatedAt: now,
      createdBy: user.uid,
      title: data.title,
      organization: data.organization,
      kind: data.kind,
      location: data.location?.trim() || null,
      isRemote: data.isRemote,
      summary: data.summary?.trim() || null,
      description: data.description,
      applyUrl: data.applyUrl?.trim() || null,
      applyEmail: data.applyEmail?.trim() || null,
      deadline: data.deadline ?? null,
      postedBy: person ? toRef(person) : null,
      postedByUid: user.uid,
      status: "review",
      applicantCount: 0,
      searchTokens: buildTextTokens(data.title, [data.organization, data.kind]),
    };
    await saveOpportunity(opp);
    await writeAudit({
      actor: user,
      action: "opportunity.post",
      targetType: "opportunity",
      targetId: opp.id,
      targetLabel: opp.title,
      ...(await requestMeta()),
    });
    revalidatePath("/portal/opportunities");
    revalidatePath("/portal/admin/opportunities");
    return { id: opp.id };
  });
}

export async function closeMyOpportunityAction(id: string) {
  return safeAction("opportunities.close", async () => {
    const user = await requirePermission("opportunities:post");
    const opp = await getOpportunity(idSchema.parse(id));
    if (!opp || opp.postedByUid !== user.uid) throw new AppError("not-found", "Opportunity");
    if (opp.status === "closed") return;
    await updateOpportunity(opp.id, { status: "closed" });
    await writeAudit({
      actor: user,
      action: "opportunity.close",
      targetType: "opportunity",
      targetId: opp.id,
      targetLabel: opp.title,
      ...(await requestMeta()),
    });
    revalidatePath("/portal/opportunities");
    revalidatePath(`/portal/opportunities/${opp.id}`);
  });
}
