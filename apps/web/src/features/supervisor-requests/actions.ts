"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import {
  allocateSupervisorInput,
  clearSupervisorAllocationInput,
  COLLECTIONS,
  DEFAULT_TENANT_ID,
  reviewSupervisorRequestInput,
  supervisorRequestInput,
  type Person,
  type SupervisorRequest,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { emitDirectNotification } from "@/features/notifications/emit";
import { getPersonById } from "@/features/people/people.repo";
import { CACHE_TAGS, entityTag } from "@/lib/cache";
import { resolveApprovalSupervisorId } from "@/features/supervisor-requests/supervisor-requests.domain";
import {
  getSupervisorRequest,
  saveSupervisorRequest,
  updateSupervisorRequest,
} from "@/features/supervisor-requests/supervisor-requests.repo";
import { requireMember, requirePermission, requestMeta } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";

async function requireStudentProfile() {
  const user = await requireMember();
  if (user.role !== "student") throw new AppError("forbidden");
  if (!user.personId) throw blocked("Your account is not linked to a directory profile yet.");
  const person = await getPersonById(user.personId);
  if (!person || person.type !== "student") {
    throw blocked("Only student profiles can request a supervisor.");
  }
  return { user, person };
}

async function loadStudentPerson(personId: string): Promise<Person> {
  const person = await getPersonById(personId);
  if (!person) throw new AppError("not-found", "Profile");
  if (person.type !== "student") throw blocked("Only students can be allocated to a supervisor.");
  return person;
}

async function loadSupervisor(supervisorPersonId: string): Promise<Person> {
  const supervisor = await getPersonById(supervisorPersonId);
  if (!supervisor || supervisor.type !== "teacher") {
    throw blocked("Pick a supervisor from the Supervisors directory.");
  }
  return supervisor;
}

async function applyAllocation(person: Person, supervisor: Person, now: string) {
  const db = await getDb();
  const people = db.collection<Person>(COLLECTIONS.people);
  await people.update(person.id, {
    supervisorPersonId: supervisor.id,
    supervisorKey: supervisor.supervisorKey,
    updatedAt: now,
  });
}

async function clearAllocationFields(person: Person, now: string) {
  const db = await getDb();
  const people = db.collection<Person>(COLLECTIONS.people);
  await people.update(person.id, {
    supervisorPersonId: null,
    supervisorKey: null,
    updatedAt: now,
  });
}

function revalidatePeople(personId: string, slug: string) {
  revalidateTag(CACHE_TAGS.peopleStudents);
  revalidateTag(entityTag.person(slug));
  revalidateTag(CACHE_TAGS.badges);
  revalidatePath("/portal/admin/people");
  revalidatePath(`/portal/admin/people/${personId}`);
  revalidatePath("/portal/profile");
  revalidatePath(`/people/${slug}`);
  revalidatePath("/people/students");
}

/** Student: submit (or replace) a formal supervisor allocation request. */
export async function submitSupervisorRequestAction(raw: unknown) {
  return safeAction("supervisorRequests.submit", async () => {
    const { user, person } = await requireStudentProfile();
    const input = supervisorRequestInput.parse(raw);
    const existing = await getSupervisorRequest(person.id);
    if (existing?.status === "pending") {
      throw blocked(
        "You already have a pending supervisor request. Wait for a decision, or cancel it first.",
      );
    }

    let preferredSupervisorId: string | null = input.preferredSupervisorId ?? null;
    let preferredSupervisorName: string | null = null;
    if (preferredSupervisorId) {
      const preferred = await loadSupervisor(preferredSupervisorId);
      preferredSupervisorId = preferred.id;
      preferredSupervisorName = preferred.fullName;
    }

    const db = await getDb();
    const now = db.now();
    const req: SupervisorRequest = {
      id: person.id,
      tenantId: DEFAULT_TENANT_ID,
      personId: person.id,
      personSlug: person.slug,
      personName: person.fullName,
      studentId: person.studentId,
      batch: person.batch,
      userUid: user.uid,
      status: "pending",
      message: input.message,
      preferredSupervisorId,
      preferredSupervisorName,
      allocatedSupervisorId: null,
      allocatedSupervisorName: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: now,
      updatedAt: now,
    };
    await saveSupervisorRequest(req);
    revalidateTag(CACHE_TAGS.badges);
    revalidatePath("/portal/profile");
    revalidatePath("/portal/admin/people");
    return { ok: true as const };
  });
}

/** Student: cancel their own pending request. */
export async function cancelSupervisorRequestAction() {
  return safeAction("supervisorRequests.cancel", async () => {
    const { person } = await requireStudentProfile();
    const existing = await getSupervisorRequest(person.id);
    if (!existing || existing.status !== "pending") {
      throw blocked("There is no pending request to cancel.");
    }
    const db = await getDb();
    await updateSupervisorRequest(person.id, {
      status: "cancelled",
      reviewedAt: db.now(),
      reviewNote: "Cancelled by student",
    });
    revalidateTag(CACHE_TAGS.badges);
    revalidatePath("/portal/profile");
    revalidatePath("/portal/admin/people");
    return { ok: true as const };
  });
}

/** Admin: approve or reject a pending request. */
export async function reviewSupervisorRequestAction(raw: unknown) {
  return safeAction("supervisorRequests.review", async () => {
    const actor = await requirePermission("people:edit");
    const input = reviewSupervisorRequestInput.parse(raw);
    const person = await loadStudentPerson(input.personId);
    const existing = await getSupervisorRequest(person.id);
    if (!existing || existing.status !== "pending") {
      throw blocked("There is no pending supervisor request for this student.");
    }

    const db = await getDb();
    const now = db.now();

    if (input.decision === "reject") {
      await updateSupervisorRequest(person.id, {
        status: "rejected",
        reviewedBy: actor.uid,
        reviewedAt: now,
        reviewNote: input.note?.trim() || null,
      });
      if (person.userUid) {
        await emitDirectNotification({
          recipientUid: person.userUid,
          excludeUid: actor.uid,
          type: "supervisor.request_rejected",
          category: "account",
          title: "Supervisor request declined",
          body: input.note?.trim()
            ? input.note.trim().slice(0, 240)
            : "Your supervisor allocation request was not approved. You can submit a new request from My profile.",
          href: "/portal/profile",
          actorName: actor.displayName,
          dedupeKey: `supervisor:reject:${person.id}:${now}`,
        });
      }
      await writeAudit({
        actor,
        action: "supervisor.request-rejected",
        targetType: "person",
        targetId: person.id,
        targetLabel: person.fullName,
        diff: { note: input.note ?? null },
        ...(await requestMeta()),
      });
      revalidatePeople(person.id, person.slug);
      return { ok: true as const };
    }

    let supervisorId: string;
    try {
      supervisorId = resolveApprovalSupervisorId(
        existing.preferredSupervisorId,
        input.supervisorPersonId,
      );
    } catch {
      throw blocked("Choose a supervisor before approving this request.");
    }
    const supervisor = await loadSupervisor(supervisorId);
    await applyAllocation(person, supervisor, now);
    await updateSupervisorRequest(person.id, {
      status: "approved",
      allocatedSupervisorId: supervisor.id,
      allocatedSupervisorName: supervisor.fullName,
      reviewedBy: actor.uid,
      reviewedAt: now,
      reviewNote: input.note?.trim() || null,
    });
    if (person.userUid) {
      await emitDirectNotification({
        recipientUid: person.userUid,
        excludeUid: actor.uid,
        type: "supervisor.allocated",
        category: "account",
        title: "Supervisor allocated",
        body: `You have been allocated under ${supervisor.fullName}.`,
        href: "/portal/profile",
        actorName: actor.displayName,
        dedupeKey: `supervisor:alloc:${person.id}:${supervisor.id}:${now}`,
      });
    }
    await writeAudit({
      actor,
      action: "supervisor.request-approved",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { supervisorId: supervisor.id, supervisorName: supervisor.fullName },
      ...(await requestMeta()),
    });
    revalidatePeople(person.id, person.slug);
    return { ok: true as const };
  });
}

/** Admin: allocate a student to a supervisor directly (with or without a request). */
export async function allocateSupervisorAction(raw: unknown) {
  return safeAction("supervisorRequests.allocate", async () => {
    const actor = await requirePermission("people:edit");
    const input = allocateSupervisorInput.parse(raw);
    const person = await loadStudentPerson(input.personId);
    const supervisor = await loadSupervisor(input.supervisorPersonId);
    const db = await getDb();
    const now = db.now();
    await applyAllocation(person, supervisor, now);

    const existing = await getSupervisorRequest(person.id);
    if (existing?.status === "pending") {
      await updateSupervisorRequest(person.id, {
        status: "approved",
        allocatedSupervisorId: supervisor.id,
        allocatedSupervisorName: supervisor.fullName,
        reviewedBy: actor.uid,
        reviewedAt: now,
        reviewNote: input.note?.trim() || "Allocated directly by admin",
      });
    }

    if (person.userUid) {
      await emitDirectNotification({
        recipientUid: person.userUid,
        excludeUid: actor.uid,
        type: "supervisor.allocated",
        category: "account",
        title: "Supervisor allocated",
        body: `You have been allocated under ${supervisor.fullName}.`,
        href: "/portal/profile",
        actorName: actor.displayName,
        dedupeKey: `supervisor:alloc:${person.id}:${supervisor.id}:${now}`,
      });
    }
    await writeAudit({
      actor,
      action: "supervisor.allocated",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { supervisorId: supervisor.id, supervisorName: supervisor.fullName },
      ...(await requestMeta()),
    });
    revalidatePeople(person.id, person.slug);
    return { ok: true as const };
  });
}

/** Admin: clear a student's supervisor allocation. */
export async function clearSupervisorAllocationAction(raw: unknown) {
  return safeAction("supervisorRequests.clear", async () => {
    const actor = await requirePermission("people:edit");
    const input = clearSupervisorAllocationInput.parse(raw);
    const person = await loadStudentPerson(input.personId);
    if (!person.supervisorPersonId && !person.supervisorKey) {
      throw blocked("This student has no supervisor allocation to clear.");
    }
    const db = await getDb();
    const now = db.now();
    await clearAllocationFields(person, now);

    if (person.userUid) {
      await emitDirectNotification({
        recipientUid: person.userUid,
        excludeUid: actor.uid,
        type: "supervisor.cleared",
        category: "account",
        title: "Supervisor allocation cleared",
        body: input.note?.trim()
          ? input.note.trim().slice(0, 240)
          : "Your supervisor allocation was cleared. You can request a new allocation from My profile.",
        href: "/portal/profile",
        actorName: actor.displayName,
        dedupeKey: `supervisor:clear:${person.id}:${now}`,
      });
    }
    await writeAudit({
      actor,
      action: "supervisor.cleared",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { note: input.note ?? null },
      ...(await requestMeta()),
    });
    revalidatePeople(person.id, person.slug);
    return { ok: true as const };
  });
}
