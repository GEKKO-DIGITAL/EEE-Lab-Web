"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { signUpInput } from "@eee/schemas";

import { requireUser } from "@/lib/auth/guards";
import { CACHE_TAGS } from "@/lib/cache";
import { safeAction } from "@/lib/errors/action-result";

import { completeSignUp } from "./service";

/** Pending Google users supply the profile details the sign-up form would have. */
export async function completeSignUpAction(input: unknown) {
  return safeAction("auth.completeSignUp", async () => {
    const user = await requireUser();
    await completeSignUp(user.uid, signUpInput.parse(input));
    revalidateTag(CACHE_TAGS.badges);
    revalidatePath("/portal/pending");
  });
}
