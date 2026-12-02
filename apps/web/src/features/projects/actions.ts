"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { atLeast } from "@eee/rbac";
import { buildTextTokens, projectToSearchDoc } from "@eee/search";
import {
  COLLECTIONS,
  projectInput,
  projectReviewInput,
  type Person,
  type Project,
  type User,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { emitDirectToPeople } from "@/features/notifications/emit";
import { getPeopleByIds, getPersonById, toRef } from "@/features/people/people.repo";
import {
  addReviewNote,
  getProject,
  saveProject,
  updateProject,
} from "@/features/projects/projects.repo";
import { getResearchAreasByIds } from "@/features/research/research.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { getDb, inc } from "@/lib/db";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId, slugWithSuffix } from "@/lib/ids";
import { withCoverUpdate } from "@/lib/media/commit";

const idSchema = z.string().min(3).max(64);
const EDITABLE: Project["status"][] = ["draft", "changes_requested"];

function assertOwner(project: Project, user: User) {
  const owner =
    (user.personId && project.studentIds.includes(user.personId)) || project.createdBy === user.uid;
  if (!owner) throw new AppError("forbidden");
}

async function buildProjectFields(input: z.infer<typeof projectInput>) {
  const [students, supervisor, areas] = await Promise.all([
    getPeopleByIds(input.studentIds),
    input.supervisorId ? getPersonById(input.supervisorId) : null,
    getResearchAreasByIds(input.researchAreaIds),
  ]);
  if (students.length !== input.studentIds.length)
    throw new AppError("validation", undefined, {
      fieldErrors: { studentIds: "One of the selected students no longer exists" },
    });
  if (input.supervisorId && (!supervisor || supervisor.type !== "teacher"))
    throw new AppError("validation", undefined, {
      fieldErrors: { supervisorId: "Pick a faculty member" },
    });
  const ordered = input.studentIds.map((id) => students.find((s) => s.id === id)!);
  return {
    title: input.title,
    summary: input.summary?.trim() || null,
    abstract: input.abstract?.trim() || null,
    type: input.type,
    year: input.year,
    students: ordered.map(toRef),
    studentIds: ordered.map((s) => s.id),
    supervisor: supervisor ? toRef(supervisor) : null,
    supervisorId: supervisor?.id ?? null,
    researchAreaIds: areas.map((a) => a.id),
    tags: input.tags,
    repoUrl: input.repoUrl?.trim() || null,
    demoUrl: input.demoUrl?.trim() || null,
    searchTokens: buildTextTokens(input.title, [
      ...input.tags,
      ...ordered.map((s) => s.fullName),
      supervisor?.fullName ?? "",
    ]),
  } satisfies Partial<Project>;
}

/** Create or update a draft. Students must be on the team; drafts stay private until submitted and approved. */
export async function saveProjectAction(input: { id?: string | null; data: unknown }) {
  return safeAction("projects.save", async () => {
    const user = await requirePermission("projects:submit");
    if (!user.personId)
      throw blocked(
        "Your account isn't linked to a directory profile yet, so you can't submit projects.",
      );
    const data = projectInput.parse(input.data);
    if (!data.studentIds.includes(user.personId))
      throw new AppError("validation", undefined, {
        fieldErrors: { studentIds: "You must be one of the students on the project" },
      });
    const fields = await buildProjectFields(data);
    const db = await getDb();
    const now = db.now();

    if (input.id) {
      const existing = await getProject(idSchema.parse(input.id));
      if (!existing) throw new AppError("not-found", "Project");
      assertOwner(existing, user);
      if (!EDITABLE.includes(existing.status))
        throw blocked(
          "This project is under review or already published, so it can't be edited. Ask your supervisor if something needs changing.",
        );
      const { change: coverChange } = await withCoverUpdate(
        {
          kind: "project-cover",
          mediaId: data.coverMediaId,
          previousPath: existing.coverPath,
          actor: user,
        },
        async ({ coverPath }) => {
          await updateProject(existing.id, { ...fields, coverPath });
        },
      );
      await writeAudit({
        actor: user,
        action: "project.update",
        targetType: "project",
        targetId: existing.id,
        targetLabel: fields.title,
        ...(coverChange !== "unchanged" ? { diff: { cover: coverChange } } : {}),
        ...(await requestMeta()),
      });
      revalidatePath(`/portal/projects/${existing.id}`);
      revalidatePath("/portal/projects");
      return { id: existing.id };
    }

    const { coverPath, result: project } = await withCoverUpdate(
      {
        kind: "project-cover",
        mediaId: data.coverMediaId,
        previousPath: null,
        actor: user,
      },
      async ({ coverPath: nextCoverPath }) => {
        const created: Project = {
          id: newId(),
          tenantId: "eee",
          createdAt: now,
          updatedAt: now,
          createdBy: user.uid,
          slug: slugWithSuffix(data.title),
          ...fields,
          reportPath: null,
          coverPath: nextCoverPath,
          status: "draft",
          submittedAt: null,
          reviewedAt: null,
          reviewedBy: null,
          reviewSummary: null,
          featured: false,
        };
        await saveProject(created);
        return created;
      },
    );
    await writeAudit({
      actor: user,
      action: "project.create",
      targetType: "project",
      targetId: project.id,
      targetLabel: project.title,
      ...(coverPath ? { diff: { cover: "changed" } } : {}),
      ...(await requestMeta()),
    });
    revalidatePath("/portal/projects");
    revalidatePath("/portal");
    return { id: project.id };
  });
}

export async function submitProjectAction(id: string) {
  return safeAction("projects.submit", async () => {
    const user = await requirePermission("projects:submit");
    const project = await getProject(idSchema.parse(id));
    if (!project) throw new AppError("not-found", "Project");
    assertOwner(project, user);
    if (!EDITABLE.includes(project.status))
      throw blocked("This project has already been submitted.");
    if (!project.supervisorId)
      throw blocked("Add a supervisor before submitting so the right teacher gets the review.");
    if (!project.abstract || project.abstract.length < 50)
      throw blocked("Write an abstract of at least a few sentences before submitting.");
    const submittedAt = new Date().toISOString();
    await updateProject(project.id, {
      status: "submitted",
      submittedAt,
      reviewSummary: null,
    });
    await emitDirectToPeople({
      personIds: [project.supervisorId],
      excludeUid: user.uid,
      type: "project.submitted",
      category: "project",
      title: "Project submitted for review",
      body: `${user.displayName} submitted "${project.title}" for your review.`,
      href: `/portal/teach/reviews/${project.id}`,
      actorName: user.displayName,
      dedupeKey: `project:submit:${project.id}:${submittedAt}`,
    });
    await writeAudit({
      actor: user,
      action: "project.submit",
      targetType: "project",
      targetId: project.id,
      targetLabel: project.title,
      ...(await requestMeta()),
    });
    revalidatePath(`/portal/projects/${project.id}`);
    revalidatePath("/portal/projects");
    revalidatePath("/portal/teach/reviews");
    revalidatePath("/portal");
  });
}

export async function withdrawProjectAction(id: string) {
  return safeAction("projects.withdraw", async () => {
    const user = await requirePermission("projects:submit");
    const project = await getProject(idSchema.parse(id));
    if (!project) throw new AppError("not-found", "Project");
    assertOwner(project, user);
    if (project.status !== "submitted") throw blocked("Only submitted projects can be withdrawn.");
    const withdrawnAt = new Date().toISOString();
    await updateProject(project.id, { status: "draft", submittedAt: null });
    if (project.supervisorId) {
      await emitDirectToPeople({
        personIds: [project.supervisorId],
        excludeUid: user.uid,
        type: "project.withdrawn",
        category: "project",
        title: "Project submission withdrawn",
        body: `${user.displayName} withdrew "${project.title}" from review.`,
        href: "/portal/teach/reviews",
        actorName: user.displayName,
        dedupeKey: `project:withdraw:${project.id}:${withdrawnAt}`,
      });
    }
    await writeAudit({
      actor: user,
      action: "project.withdraw",
      targetType: "project",
      targetId: project.id,
      targetLabel: project.title,
      ...(await requestMeta()),
    });
    revalidatePath(`/portal/projects/${project.id}`);
    revalidatePath("/portal/projects");
    revalidatePath("/portal/teach/reviews");
  });
}

/** Teacher review. Approve publishes immediately (teachers hold `projects:publish` by policy); admins can review anything. */
export async function reviewProjectAction(id: string, input: unknown) {
  return safeAction("projects.review", async () => {
    const user = await requirePermission("projects:review");
    const review = projectReviewInput.parse(input);
    const project = await getProject(idSchema.parse(id));
    if (!project) throw new AppError("not-found", "Project");
    const isAdmin = atLeast(user.role, "admin");
    if (!isAdmin && project.supervisorId !== user.personId) throw new AppError("forbidden");
    if (project.status !== "submitted") throw blocked("This project isn't awaiting review.");

    const now = new Date().toISOString();
    const status: Project["status"] =
      review.decision === "approve"
        ? "published"
        : review.decision === "changes"
          ? "changes_requested"
          : "rejected";
    await addReviewNote(project.id, {
      by: user.uid,
      byName: user.displayName,
      at: now,
      text: review.text,
      decision: review.decision,
    });
    await updateProject(project.id, {
      status,
      reviewedAt: now,
      reviewedBy: user.uid,
      reviewSummary: review.text.slice(0, 600),
    });

    if (status === "published") {
      // Denormalised counters + search index; Functions re-check these hourly.
      const db = await getDb();
      const people = db.collection<Person>(COLLECTIONS.people);
      for (const sid of project.studentIds) await people.update(sid, { projectCount: inc(1) });
      await upsertSearchDoc(projectToSearchDoc({ ...project, status }, now));
      revalidateTag(CACHE_TAGS.projects);
      revalidateTag(CACHE_TAGS.stats);
      revalidatePath("/projects");
    }
    await writeAudit({
      actor: user,
      action: `project.${review.decision}`,
      targetType: "project",
      targetId: project.id,
      targetLabel: project.title,
      ...(await requestMeta()),
    });
    const decisionTitle =
      review.decision === "approve"
        ? "Project approved and published"
        : review.decision === "changes"
          ? "Project changes requested"
          : "Project not accepted";
    await emitDirectToPeople({
      personIds: project.studentIds,
      excludeUid: user.uid,
      type: "project.reviewed",
      category: "project",
      title: decisionTitle,
      body: `${user.displayName} reviewed "${project.title}": ${review.text}`,
      href: `/portal/projects/${project.id}`,
      actorName: user.displayName,
      dedupeKey: `project:review:${project.id}:${now}`,
    });
    revalidatePath(`/portal/teach/reviews/${project.id}`);
    revalidatePath("/portal/teach/reviews");
    revalidatePath(`/portal/projects/${project.id}`);
    revalidatePath("/portal/projects");
    return { status };
  });
}
