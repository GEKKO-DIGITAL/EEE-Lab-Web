import type { Metadata } from "next";
import Link from "next/link";
import { MailX } from "lucide-react";

import { ROLE_LABEL } from "@eee/rbac";

import { Button } from "@/components/ui/button";
import { env, isDemoAuth } from "@/env";
import { InviteAcceptForm } from "@/features/invites/components/invite-accept-form";
import { previewInvite } from "@/features/invites/service";

export const metadata: Metadata = { title: "Accept invitation", robots: { index: false } };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const preview = token.length >= 16 && token.length <= 80 ? await previewInvite(token) : null;

  if (!preview || preview.status !== "open") {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
          <MailX className="size-6" />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">This invitation can't be used</h1>
        <p className="text-muted-foreground max-w-sm text-pretty">
          {preview?.status === "used"
            ? "It has already been accepted. Sign in to continue."
            : preview?.status === "expired"
              ? "It has expired. Ask the person who invited you to send a new one."
              : "It may have been withdrawn or the link is incomplete. Ask the person who invited you for a new link."}
        </p>
        <Button variant="outline" asChild>
          <Link href="/sign-in">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <span className="eyebrow">Invitation</span>
        <h1 className="text-2xl font-semibold tracking-tight">
          You've been invited as {ROLE_LABEL[preview.role]}
        </h1>
        <p className="text-muted-foreground text-pretty text-sm">
          {preview.invitedByName} invited{" "}
          <span className="text-foreground font-medium">{preview.email}</span>
          {preview.personName ? (
            <>
              {" "}
              and linked it to the profile of{" "}
              <span className="text-foreground font-medium">{preview.personName}</span>
            </>
          ) : null}
          . Sign in with that email to activate your account.
        </p>
      </div>
      <InviteAcceptForm
        token={token}
        email={preview.email}
        firebaseReady={Boolean(env.NEXT_PUBLIC_FIREBASE_API_KEY)}
        demo={isDemoAuth}
      />
    </div>
  );
}
