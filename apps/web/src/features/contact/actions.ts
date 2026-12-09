"use server";

import { revalidateTag } from "next/cache";
import { headers } from "next/headers";

import { contactInput, type Message } from "@eee/schemas";

import { createMessage } from "@/features/inbox/messages.repo";
import { CACHE_TAGS } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { safeAction } from "@/lib/errors/action-result";
import { newId } from "@/lib/ids";
import { verifyAppCheck } from "@/lib/security/app-check";
import { assertRateLimit } from "@/lib/security/rate-limit";

/**
 * Public, unauthenticated write. Defended in layers: rate limit per IP,
 * honeypot field, Zod validation, and (when enforced) an App Check token
 * passed alongside the form values since server actions cannot carry headers.
 */
export async function sendContactMessageAction(input: unknown, appCheckToken?: string | null) {
  return safeAction("contact.send", async () => {
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "anonymous";
    await assertRateLimit("contact", ip);
    await verifyAppCheck(appCheckToken, "contact.send");
    const parsed = contactInput.parse(input);
    // Honeypot filled → silently accept without storing.
    if (parsed.website) return { ok: true as const };
    const db = await getDb();
    const now = db.now();
    const message: Message = {
      id: newId(),
      tenantId: "eee",
      createdAt: now,
      updatedAt: now,
      createdBy: null,
      name: parsed.name,
      email: parsed.email,
      subject: parsed.subject,
      body: parsed.body,
      topic: parsed.topic,
      read: false,
      archived: false,
      handledBy: null,
      handledAt: null,
      ip,
    };
    await createMessage(message);
    revalidateTag(CACHE_TAGS.badges);
    return { ok: true as const };
  });
}
