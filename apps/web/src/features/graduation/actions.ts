"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { outranks } from "@eee/rbac";
import { personToSearchDoc } from "@eee/search";
import {
  canSubmitGraduationRequest,
  COLLECTIONS,
  DEFAULT_TENANT_ID,
  graduationExtendInput,
  graduationReviewDecisionInput,
  graduationUpgradeInput,
  validateExtensionTargetYear,
  type GraduationRequest,
  type Person,
  type User,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { getUserByUid } from "@/features/auth/users.repo";
import { emitDirectNotification } from "@/features/notifications/emit";
import { getPersonById } from "@/features/people/people.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { recountPublicStatsIfMemory } from "@/features/site/site.repo";
import { CACHE_TAGS, entityTag } from "@/lib/cache";
import { requirePermission, requireRole, requestMeta } from "@/lib/auth/guards";
import { getDb, inc } from "@/lib/db";
import { safeAction } from "@/lib/errors/action-result";
import { AppError, blocked } from "@/lib/errors/app-error";
import { getRealtimeBus } from "@/lib/realtime/hub";
import { assertRateLimit } from "@/lib/security/rate-limit";

import { getGraduationRequest } from "./graduation.repo";
import { runAlumniTransitionPass, syncPromotedAlumniAuth } from "./transition";

const clean = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

function revalidateGraduationQueueOnly() {
  revalidateTag(CACHE_TAGS.badges);
  revalidatePath("/portal/profile");
  revalidatePath("/portal/admin");
  revalidatePath("/portal/admin/graduations");
}

function revalidateGraduationViews(slug?: string) {
  revalidateTag(CACHE_TAGS.peopleStudents);
  revalidateTag(CACHE_TAGS.peopleAlumni);
  revalidateTag(CACHE_TAGS.peopleBatches);
  if (slug) revalidateTag(entityTag.person(slug));
  revalidateTag(CACHE_TAGS.stats);
  revalidateTag(CACHE_TAGS.badges);
  revalidatePath("/");
  revalidatePath("/people");
  revalidatePath("/people/students");
  revalidatePath("/people/alumni");
  revalidatePath("/portal");
  revalidatePath("/portal/profile");
  revalidatePath("/portal/admin");
  revalidatePath("/portal/admin/people");
  revalidatePath("/portal/admin/graduations");
  revalidatePath("/portal/admin/accounts");
  revalidatePath("/portal/admin/system");
  if (slug) revalidatePath(`/people/${slug}`);
}

async function loadStudentForSelfRequest() {
  const user = await requirePermission("profile:edit-own");
  if (user.role !== "student") {
    throw blocked("Only current student accounts can submit graduation requests.");
  }
  await assertRateLimit("graduation", user.uid);
  if (!user.personId) {
    throw blocked("Your account isn't linked to a directory profile yet.");
  }
  const person = await getPersonById(user.personId);
  if (!person || person.userUid !== user.uid) {
    throw new AppError("forbidden");
  }
  return { user, person };
}

/** Student requests an early transition to Alumni with non-image academic verification details. */
export async function submitGraduationUpgradeAction(raw: unknown) {
  return safeAction("graduation.submitUpgrade", async () => {
    const { user, person: prePerson } = await loadStudentForSelfRequest();
    const data = graduationUpgradeInput.parse(raw);

    const db = await getDb();
    const peopleCol = db.collection<Person>(COLLECTIONS.people);
    const reqCol = db.collection<GraduationRequest>(COLLECTIONS.graduationRequests);
    const now = db.now();

    const { person, req } = await db.transaction(async (tx) => {
      const freshPerson = await tx.get(peopleCol, prePerson.id);
      if (!freshPerson || freshPerson.userUid !== user.uid) {
        throw new AppError("forbidden");
      }
      const existing = await tx.get(reqCol, freshPerson.id);
      const gate = canSubmitGraduationRequest(freshPerson, existing, "upgrade");
      if (!gate.allowed) throw blocked(gate.reason);

      const nextReq: GraduationRequest = {
        id: freshPerson.id,
        tenantId: DEFAULT_TENANT_ID,
        personId: freshPerson.id,
        personSlug: freshPerson.slug,
        personName: freshPerson.fullName,
        studentId: freshPerson.studentId,
        batch: freshPerson.batch,
        currentGraduationYear: freshPerson.graduationYear!,
        userUid: user.uid,
        kind: "upgrade",
        status: "pending",
        finalSemester: data.finalSemester,
        thesisTitle: data.thesisTitle,
        supervisorName: data.supervisorName,
        currentPosition: clean(data.currentPosition),
        currentOrganization: clean(data.currentOrganization),
        declarationConfirmed: true,
        requestedGraduationYear: null,
        reason: null,
        rejectedExtensionYear:
          existing?.rejectedExtensionYear ??
          (existing?.kind === "extend" && existing.status === "rejected"
            ? existing.currentGraduationYear
            : null),
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: now,
        updatedAt: now,
      };
      tx.set(reqCol, nextReq.personId, nextReq);
      return { person: freshPerson, req: nextReq };
    });

    await writeAudit({
      actor: user,
      action: "graduation.request-upgrade",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { finalSemester: req.finalSemester, currentGraduationYear: req.currentGraduationYear },
      ...(await requestMeta()),
    });
    revalidateGraduationQueueOnly();
    return { status: req.status };
  });
}

/** Student requests a year-gap extension to push their expected graduation year forward. */
export async function submitGraduationExtendAction(raw: unknown) {
  return safeAction("graduation.submitExtend", async () => {
    const { user, person: prePerson } = await loadStudentForSelfRequest();
    const data = graduationExtendInput.parse(raw);

    const db = await getDb();
    const peopleCol = db.collection<Person>(COLLECTIONS.people);
    const reqCol = db.collection<GraduationRequest>(COLLECTIONS.graduationRequests);
    const now = db.now();

    const { person, req } = await db.transaction(async (tx) => {
      const freshPerson = await tx.get(peopleCol, prePerson.id);
      if (!freshPerson || freshPerson.userUid !== user.uid) {
        throw new AppError("forbidden");
      }
      const existing = await tx.get(reqCol, freshPerson.id);
      const gate = canSubmitGraduationRequest(freshPerson, existing, "extend");
      if (!gate.allowed) throw blocked(gate.reason);

      const yearCheck = validateExtensionTargetYear(
        freshPerson.graduationYear!,
        data.requestedGraduationYear,
      );
      if (!yearCheck.ok) {
        throw new AppError("validation", yearCheck.message, {
          fieldErrors: { requestedGraduationYear: yearCheck.message },
        });
      }

      const nextReq: GraduationRequest = {
        id: freshPerson.id,
        tenantId: DEFAULT_TENANT_ID,
        personId: freshPerson.id,
        personSlug: freshPerson.slug,
        personName: freshPerson.fullName,
        studentId: freshPerson.studentId,
        batch: freshPerson.batch,
        currentGraduationYear: freshPerson.graduationYear!,
        userUid: user.uid,
        kind: "extend",
        status: "pending",
        finalSemester: null,
        thesisTitle: null,
        supervisorName: null,
        currentPosition: null,
        currentOrganization: null,
        declarationConfirmed: false,
        requestedGraduationYear: data.requestedGraduationYear,
        reason: data.reason,
        rejectedExtensionYear: existing?.rejectedExtensionYear ?? null,
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: now,
        updatedAt: now,
      };
      tx.set(reqCol, nextReq.personId, nextReq);
      return { person: freshPerson, req: nextReq };
    });

    await writeAudit({
      actor: user,
      action: "graduation.request-extend",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: {
        from: person.graduationYear,
        to: data.requestedGraduationYear,
      },
      ...(await requestMeta()),
    });
    revalidateGraduationQueueOnly();
    return { status: req.status };
  });
}

/** Admin approves a student's early Alumni upgrade or year-gap graduation extension. */
export async function approveGraduationRequestAction(raw: unknown) {
  return safeAction("graduation.approve", async () => {
    const actor = await requirePermission("registrations:review");
    const input = graduationReviewDecisionInput.parse(raw);

    // Pre-check linked user rank outside the transaction (rank check reads `users`).
    const preReq = await getGraduationRequest(input.personId);
    if (!preReq) throw new AppError("not-found", "Graduation request");
    if (preReq.status !== "pending") {
      throw blocked("This graduation request has already been processed.");
    }
    const prePerson = await getPersonById(preReq.personId);
    if (prePerson?.userUid) {
      const linked = await getUserByUid(prePerson.userUid);
      if (linked && !outranks(actor.role, linked.role)) {
        throw new AppError("forbidden");
      }
    }

    const db = await getDb();
    const reqCol = db.collection<GraduationRequest>(COLLECTIONS.graduationRequests);
    const peopleCol = db.collection<Person>(COLLECTIONS.people);
    const usersCol = db.collection<User & { id: string }>(COLLECTIONS.users);
    const now = db.now();
    const reviewNote = clean(input.reviewNote);

    const committed = await db.transaction(async (tx) => {
      const req = await tx.get(reqCol, input.personId);
      if (!req) throw new AppError("not-found", "Graduation request");
      if (req.status !== "pending") {
        throw blocked("This graduation request has already been processed.");
      }

      const person = await tx.get(peopleCol, req.personId);
      if (!person) throw new AppError("not-found", "Profile");
      if (person.type !== "student") {
        tx.update(reqCol, req.personId, {
          status: "auto_completed",
          reviewedBy: actor.uid,
          reviewedAt: now,
          reviewNote: "Profile is no longer listed as a student.",
          updatedAt: now,
        });
        return { outcome: "already-not-student" as const, person };
      }

      if (req.kind === "upgrade") {
        const patch: Partial<Person> = { type: "alumni", updatedAt: now };
        if (req.currentPosition) patch.currentPosition = req.currentPosition;
        if (req.currentOrganization) patch.currentOrganization = req.currentOrganization;

        // The linked student login is promoted in the same commit; otherwise a failure
        // between the two writes would strand an alumni profile with a student account
        // (the nightly job only scans student profiles).
        const linked = person.userUid ? await tx.get(usersCol, person.userUid) : null;
        const promotedUid = linked && linked.role === "student" ? linked.uid : null;

        tx.update(peopleCol, person.id, patch);
        tx.update(reqCol, req.personId, {
          status: "approved",
          reviewedBy: actor.uid,
          reviewedAt: now,
          reviewNote,
          updatedAt: now,
        });
        if (promotedUid) {
          tx.update(usersCol, promotedUid, {
            role: "alumni",
            sessionVersion: inc(1),
            authClaimsSyncPending: true,
            updatedAt: now,
          });
        }
        return { outcome: "upgrade" as const, req, person, patch, promotedUid };
      }

      const targetYear = req.requestedGraduationYear;
      if (!targetYear) throw blocked("Requested graduation year is missing.");
      const baseYear = person.graduationYear ?? req.currentGraduationYear;
      const yearCheck = validateExtensionTargetYear(baseYear, targetYear);
      if (!yearCheck.ok) throw blocked(yearCheck.message);

      tx.update(peopleCol, person.id, { graduationYear: targetYear, updatedAt: now });
      tx.update(reqCol, req.personId, {
        status: "approved",
        reviewedBy: actor.uid,
        reviewedAt: now,
        reviewNote,
        updatedAt: now,
      });
      return { outcome: "extend" as const, req, person, targetYear };
    });

    if (committed.outcome === "already-not-student") {
      revalidateGraduationViews(committed.person.slug);
      throw blocked(`${committed.person.fullName} is already listed as ${committed.person.type}.`);
    }

    if (committed.outcome === "upgrade") {
      const { req, person, patch, promotedUid } = committed;
      await upsertSearchDoc(personToSearchDoc({ ...person, ...patch, updatedAt: now }, now));
      // Claims sync failures leave `authClaimsSyncPending` set; the nightly job retries them.
      if (promotedUid) {
        await syncPromotedAlumniAuth(promotedUid);
        await emitDirectNotification({
          recipientUid: promotedUid,
          excludeUid: actor.uid,
          type: "graduation.upgrade_approved",
          category: "graduation",
          title: "Welcome to EEE Alumni",
          body: "Your early Alumni upgrade request was approved. Refresh your session to access Alumni features.",
          href: "/portal/profile",
          actorName: actor.displayName,
          dedupeKey: `graduation:approve-upgrade:${person.id}:${now}`,
        });
        getRealtimeBus().notifyRoleChanged(promotedUid, "alumni");
      }
      await recountPublicStatsIfMemory();
      await writeAudit({
        actor,
        action: "graduation.approve-upgrade",
        targetType: "person",
        targetId: person.id,
        targetLabel: person.fullName,
        diff: { from: "student", to: "alumni", finalSemester: req.finalSemester },
        ...(await requestMeta()),
      });
      revalidateGraduationViews(person.slug);
      return { kind: "upgrade" as const, personId: person.id };
    }

    const { person, targetYear } = committed;
    await upsertSearchDoc(
      personToSearchDoc({ ...person, graduationYear: targetYear, updatedAt: now }, now),
    );
    await writeAudit({
      actor,
      action: "graduation.approve-extend",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { from: person.graduationYear, to: targetYear },
      ...(await requestMeta()),
    });
    if (person.userUid) {
      await emitDirectNotification({
        recipientUid: person.userUid,
        excludeUid: actor.uid,
        type: "graduation.extend_approved",
        category: "graduation",
        title: "Graduation extension approved",
        body: `Your expected graduation year has been updated to ${targetYear}.`,
        href: "/portal/profile",
        actorName: actor.displayName,
        dedupeKey: `graduation:approve-extend:${person.id}:${now}`,
      });
    }
    revalidateGraduationViews(person.slug);
    return { kind: "extend" as const, personId: person.id, graduationYear: targetYear };
  });
}

/** Admin declines a graduation upgrade or extension request with an optional explanation. */
export async function rejectGraduationRequestAction(raw: unknown) {
  return safeAction("graduation.reject", async () => {
    const actor = await requirePermission("registrations:review");
    const input = graduationReviewDecisionInput.parse(raw);

    const db = await getDb();
    const reqCol = db.collection<GraduationRequest>(COLLECTIONS.graduationRequests);
    const now = db.now();
    const reviewNote = clean(input.reviewNote);

    const req = await db.transaction(async (tx) => {
      const existing = await tx.get(reqCol, input.personId);
      if (!existing) throw new AppError("not-found", "Graduation request");
      if (existing.status !== "pending") {
        throw blocked("This graduation request has already been processed.");
      }
      tx.update(reqCol, existing.personId, {
        status: "rejected",
        ...(existing.kind === "extend"
          ? { rejectedExtensionYear: existing.currentGraduationYear }
          : {}),
        reviewedBy: actor.uid,
        reviewedAt: now,
        reviewNote,
        updatedAt: now,
      });
      return existing;
    });

    await writeAudit({
      actor,
      action: req.kind === "upgrade" ? "graduation.reject-upgrade" : "graduation.reject-extend",
      targetType: "person",
      targetId: req.personId,
      targetLabel: req.personName,
      diff: { kind: req.kind, reviewNote },
      ...(await requestMeta()),
    });
    await emitDirectNotification({
      recipientUid: req.userUid,
      excludeUid: actor.uid,
      type: "graduation.request_rejected",
      category: "graduation",
      title:
        req.kind === "upgrade"
          ? "Alumni upgrade request declined"
          : "Graduation extension declined",
      body: reviewNote
        ? `Review note: ${reviewNote}`
        : "Your graduation request was not approved. Check your profile for details.",
      href: "/portal/profile",
      actorName: actor.displayName,
      dedupeKey: `graduation:reject:${req.personId}:${now}`,
    });
    revalidateGraduationQueueOnly();
    return { personId: req.personId };
  });
}

/**
 * Master Control manual trigger for the automated alumni transition pass.
 * Strictly guarded by `masteradmin` to match `/portal/admin/system`.
 */
export async function runAlumniTransitionNowAction() {
  return safeAction("graduation.runNow", async () => {
    const actor = await requireRole("masteradmin");
    const result = await runAlumniTransitionPass(actor, new Date(), await requestMeta());
    revalidateGraduationViews();
    return result;
  });
}
