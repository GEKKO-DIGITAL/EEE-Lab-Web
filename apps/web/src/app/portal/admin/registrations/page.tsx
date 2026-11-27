import type { Metadata } from "next";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { RegistrationQueue } from "@/features/registrations/components/registration-queue";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Registration requests" };

export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ focus?: string }>;
}) {
  await requirePermission("registrations:review");
  const { focus } = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Registration requests"
        description="Students and alumni who signed up and are waiting for approval. Link each one to their directory profile so IDs and batches stay accurate."
      />
      <RegistrationQueue focus={focus ?? null} />
    </div>
  );
}
