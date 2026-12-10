import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";

import { can } from "@eee/rbac";

import { ConfirmAction } from "@/components/admin/confirm-action";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { getUserByUid } from "@/features/auth/users.repo";
import { listPapersByAuthor } from "@/features/papers/papers.repo";
import { deletePersonAction } from "@/features/people/admin-actions";
import { PersonForm } from "@/features/people/components/person-form";
import { PrivateContactForm } from "@/features/people/components/private-contact-form";
import { getPersonById, getPrivateContact } from "@/features/people/people.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { canManageLinkedPerson } from "@/lib/auth/admin-profile-guard";
import { requirePermission } from "@/lib/auth/guards";
import { resolveUrl } from "@/lib/storage";

export const metadata: Metadata = { title: "Edit person" };

export default async function EditPersonPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePermission("people:edit");
  const { id } = await params;
  const person = await getPersonById(id);
  if (!person) notFound();
  const canPrivate = can(viewer.role, "directory:view-private-contact");
  const account = person.userUid ? await getUserByUid(person.userUid) : null;
  const editable = canManageLinkedPerson(viewer, account);
  const [areas, contact, photoPreviewUrl, cvPreviewUrl, linkedPapers] = await Promise.all([
    editable ? listResearchAreas() : Promise.resolve([]),
    canPrivate && editable ? getPrivateContact(id) : Promise.resolve(null),
    person.photoPath?.startsWith("/") || /^https?:\/\//i.test(person.photoPath ?? "")
      ? Promise.resolve(person.photoPath)
      : resolveUrl(person.photoPath),
    person.cvPath?.startsWith("/") || /^https?:\/\//i.test(person.cvPath ?? "")
      ? Promise.resolve(person.cvPath)
      : resolveUrl(person.cvPath),
    editable
      ? listPapersByAuthor(person.id, 50).catch((err) => {
          console.error("[admin/people] failed to load linked papers", err);
          return [];
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title={person.fullName}
        backHref="/portal/admin/people"
        backLabel="Back to people"
        description={
          account
            ? `Linked to account ${account.email}`
            : "Not linked to an account yet. Linking happens when a member is approved or from Accounts."
        }
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button variant="outline" size="sm" className="w-full sm:w-auto" asChild>
              <Link href={`/people/${person.slug}`} target="_blank">
                <ExternalLink className="size-4" /> Public profile
              </Link>
            </Button>
            {editable && can(viewer.role, "people:delete") ? (
              <ConfirmAction
                action={deletePersonAction}
                input={{ id: person.id }}
                title={`Delete ${person.fullName}?`}
                description="This removes the directory profile and unlinks any account. Papers and projects that credit this person must be reassigned first."
                confirmLabel="Delete profile"
                successMessage="Profile deleted"
                invalidate={[["admin", "table", "people"], ["people"], ["search"]]}
                redirectTo="/portal/admin/people"
                variant="destructive"
                className="w-full sm:w-auto"
              >
                <Trash2 className="size-4" /> Delete
              </ConfirmAction>
            ) : null}
          </div>
        }
      />
      {editable ? (
        <>
          <PersonForm
            person={person}
            areas={areas}
            backHref="/portal/admin/people"
            photoPreviewUrl={photoPreviewUrl}
            cvPreviewUrl={cvPreviewUrl}
            linkedPapers={linkedPapers}
          />
          {canPrivate ? <PrivateContactForm personId={person.id} contact={contact} /> : null}
        </>
      ) : (
        <div
          role="status"
          className="bg-muted/50 flex flex-col gap-3 rounded-xl border p-6 text-sm"
        >
          <p className="font-medium">Profile protected</p>
          <p className="text-muted-foreground">
            This profile belongs to another administrator and can only be modified by its owner.
          </p>
          <div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/portal/admin/people">Back to People</Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
