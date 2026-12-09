"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { writeAudit } from "@/features/audit/audit.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { CACHE_TAGS } from "@/lib/cache";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";

import { getMessage, updateMessage } from "./messages.repo";

const id = z.string().min(1).max(128);

function bust() {
  revalidateTag(CACHE_TAGS.badges);
  revalidatePath("/portal/admin");
  revalidatePath("/portal/admin/inbox");
}

export async function markMessageReadAction(raw: unknown) {
  return safeAction("inbox.markRead", async () => {
    await requirePermission("inbox:view");
    const input = z.object({ id, read: z.boolean() }).parse(raw);
    const m = await getMessage(input.id);
    if (!m) throw new AppError("not-found", "Message");
    if (m.read !== input.read) await updateMessage(m.id, { read: input.read });
    bust();
  });
}

export async function setMessageHandledAction(raw: unknown) {
  return safeAction("inbox.handle", async () => {
    const actor = await requirePermission("inbox:handle");
    const input = z.object({ id, handled: z.boolean() }).parse(raw);
    const m = await getMessage(input.id);
    if (!m) throw new AppError("not-found", "Message");
    await updateMessage(
      m.id,
      input.handled
        ? { handledBy: actor.uid, handledAt: new Date().toISOString(), read: true }
        : { handledBy: null, handledAt: null },
    );
    if (input.handled)
      await writeAudit({
        actor,
        action: "inbox.handle",
        targetType: "message",
        targetId: m.id,
        targetLabel: m.subject,
        ...(await requestMeta()),
      });
    bust();
  });
}

export async function archiveMessageAction(raw: unknown) {
  return safeAction("inbox.archive", async () => {
    const actor = await requirePermission("inbox:handle");
    const input = z.object({ id, archived: z.boolean() }).parse(raw);
    const m = await getMessage(input.id);
    if (!m) throw new AppError("not-found", "Message");
    await updateMessage(m.id, { archived: input.archived, read: true });
    await writeAudit({
      actor,
      action: input.archived ? "inbox.archive" : "inbox.restore",
      targetType: "message",
      targetId: m.id,
      targetLabel: m.subject,
      ...(await requestMeta()),
    });
    bust();
  });
}
