import type { Metadata } from "next";

import { personType, type PersonType } from "@eee/schemas";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { PersonForm } from "@/features/people/components/person-form";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Add person" };

export default async function NewPersonPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  await requirePermission("people:create");
  const { type } = await searchParams;
  const areas = await listResearchAreas();
  const defaultType: PersonType = personType.safeParse(type).success
    ? (type as PersonType)
    : "student";
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PortalPageHeader
        title="Add person"
        backHref="/portal/admin/people"
        backLabel="Back to people"
        description="Create a directory profile. Members can later claim it when they sign up with a matching student ID."
      />
      <PersonForm
        person={null}
        areas={areas}
        defaultType={defaultType}
        backHref="/portal/admin/people"
      />
    </div>
  );
}
