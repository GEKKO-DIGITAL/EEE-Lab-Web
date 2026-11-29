"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { outranks } from "@eee/rbac";
import { personToSearchDoc } from "@eee/search";
import {
  canSubmitGraduationRequest,
  DEFAULT_TENANT_ID,
  graduationExtendInput,
  graduationReviewDecisionInput,
  graduationUpgradeInput,
  validateExtensionTargetYear,
  type GraduationRequest,
  type Person,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { getUserByUid } from "@/features/auth/users.repo";
import { getPersonById, updatePerson } from "@/features/people/people.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requireRole, requestMeta } from "@/lib/auth/guards";
import { safeAction } from "@/lib/errors/action-result";
import { AppError, blocked } from "@/lib/errors/app-error";
import { assertRateLimit } from "@/lib/security/rate-limit";

import {
  getGraduationRequest,
  saveGraduationRequest,
  updateGraduationRequest,
} from "./graduation.repo";
import {
  recountPublicStats,
  runAlumniTransitionPass,
  syncLinkedRoleForPersonType,
} from "./transition";

const clean = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

function revalidateGraduationViews(slug?: string) {
  revalidateTag(CACHE_TAGS.people);
  revalidateTag(CACHE_TAGS.stats);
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
    const { user, person } = await loadStudentForSelfRequest();
    const existing = await getGraduationRequest(person.id);
    const gate = canSubmitGraduationRequest(person, existing, "upgrade");
    if (!gate.allowed) throw blocked(gate.reason);

    const data = graduationUpgradeInput.parse(raw);
    const now = new Date().toISOString();
    const req: GraduationRequest = {
      id: person.id,
      tenantId: DEFAULT_TENANT_ID,
      personId: person.id,
      personSlug: person.slug,
      personName: person.fullName,
      studentId: person.studentId,
      batch: person.batch,
      currentGraduationYear: person.graduationYear!,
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
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: now,
      updatedAt: now,
    };
    await saveGraduationRequest(req);
    await writeAudit({
      actor: user,
      action: "graduation.request-upgrade",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { finalSemester: req.finalSemester, currentGraduationYear: req.currentGraduationYear },
      ...(await requestMeta()),
    });
    revalidateGraduationViews();
    return { status: req.status };
  });
}

/** Student requests a year-gap extension to push their expected graduation year forward. */
export async function submitGraduationExtendAction(raw: unknown) {
  return safeAction("graduation.submitExtend", async () => {
    const { user, person } = await loadStudentForSelfRequest();
    const existing = await getGraduationRequest(person.id);
    const gate = canSubmitGraduationRequest(person, existing, "extend");
    if (!gate.allowed) throw blocked(gate.reason);

    const data = graduationExtendInput.parse(raw);
    const yearCheck = validateExtensionTargetYear(
      person.graduationYear!,
      data.requestedGraduationYear,
    );
    if (!yearCheck.ok) {
      throw new AppError("validation", yearCheck.message, {
        fieldErrors: { requestedGraduationYear: yearCheck.message },
      });
    }

    const now = new Date().toISOString();
    const req: GraduationRequest = {
      id: person.id,
      tenantId: DEFAULT_TENANT_ID,
      personId: person.id,
      personSlug: person.slug,
      personName: person.fullName,
      studentId: person.studentId,
      batch: person.batch,
      currentGraduationYear: person.graduationYear!,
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
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: now,
      updatedAt: now,
    };
    await saveGraduationRequest(req);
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
    revalidateGraduationViews();
    return { status: req.status };
  });
}

/** Admin approves a student's early Alumni upgrade or year-gap graduation extension. */
export async function approveGraduationRequestAction(raw: unknown) {
  return safeAction("graduation.approve", async () => {
    const actor = await requirePermission("registrations:review");
    const input = graduationReviewDecisionInput.parse(raw);
    const req = await getGraduationRequest(input.personId);
    if (!req) throw new AppError("not-found", "Graduation request");
    if (req.status !== "pending") {
      throw blocked("This graduation request has already been processed.");
    }

    const person = await getPersonById(req.personId);
    if (!person) throw new AppError("not-found", "Profile");
    if (person.type !== "student") {
      await updateGraduationRequest(req.personId, {
        status: "auto_completed",
        reviewedBy: actor.uid,
        reviewedAt: new Date().toISOString(),
        reviewNote: "Profile is no longer listed as a student.",
      });
      throw blocked(`${person.fullName} is already listed as ${person.type}.`);
    }

    if (person.userUid) {
      const linked = await getUserByUid(person.userUid);
      if (linked && !outranks(actor.role, linked.role)) {
        throw new AppError("forbidden");
      }
    }

    const now = new Date().toISOString();
    const reviewNote = clean(input.reviewNote);

    if (req.kind === "upgrade") {
      const patch: Partial<Person> = { type: "alumni" };
      if (req.currentPosition) patch.currentPosition = req.currentPosition;
      if (req.currentOrganization) patch.currentOrganization = req.currentOrganization;

      await updatePerson(person.id, patch);
      await upsertSearchDoc(personToSearchDoc({ ...person, ...patch, updatedAt: now }, now));
      await syncLinkedRoleForPersonType(person, "alumni");
      await updateGraduationRequest(req.personId, {
        status: "approved",
        reviewedBy: actor.uid,
        reviewedAt: now,
        reviewNote,
      });
      await recountPublicStats();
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

    // Extension request
    const targetYear = req.requestedGraduationYear;
    if (!targetYear) throw blocked("Requested graduation year is missing.");
    const yearCheck = validateExtensionTargetYear(req.currentGraduationYear, targetYear);
    if (!yearCheck.ok) throw blocked(yearCheck.message);

    await updatePerson(person.id, { graduationYear: targetYear });
    await upsertSearchDoc(
      personToSearchDoc({ ...person, graduationYear: targetYear, updatedAt: now }, now),
    );
    await updateGraduationRequest(req.personId, {
      status: "approved",
      reviewedBy: actor.uid,
      reviewedAt: now,
      reviewNote,
    });
    await writeAudit({
      actor,
      action: "graduation.approve-extend",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { from: person.graduationYear, to: targetYear },
      ...(await requestMeta()),
    });
    revalidateGraduationViews(person.slug);
    return { kind: "extend" as const, personId: person.id, graduationYear: targetYear };
  });
}

/** Admin declines a graduation upgrade or extension request with an optional explanation. */
export async function rejectGraduationRequestAction(raw: unknown) {
  return safeAction("graduation.reject", async () => {
    const actor = await requirePermission("registrations:review");
    const input = graduationReviewDecisionInput.parse(raw);
    const req = await getGraduationRequest(input.personId);
    if (!req) throw new AppError("not-found", "Graduation request");
    if (req.status !== "pending") {
      throw blocked("This graduation request has already been processed.");
    }

    const now = new Date().toISOString();
    const reviewNote = clean(input.reviewNote);
    await updateGraduationRequest(req.personId, {
      status: "rejected",
      reviewedBy: actor.uid,
      reviewedAt: now,
      reviewNote,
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
    revalidateGraduationViews(req.personSlug);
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
