"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { projectToSearchDoc } from "@eee/search";
import { COLLECTIONS, type Person, type Project } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { emitDirectToPeople } from "@/features/notifications/emit";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { getDb, inc } from "@/lib/db";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { dropMediaObject } from "@/lib/media/commit";

import { deleteProject, getProject, updateProject } from "./projects.repo";

const id = z.string().min(1);

function invalidate(p: Pick<Project, "id" | "slug">) {
  revalidateTag(CACHE_TAGS.projects);
  revalidateTag(CACHE_TAGS.stats);
  revalidatePath("/");
  revalidatePath("/projects");
  revalidatePath(`/projects/${p.slug}`);
  revalidatePath(`/portal/projects/${p.id}`);
  revalidatePath("/portal/admin/projects");
}

export async function featureProjectAction(raw: unknown) {
  return safeAction("projects.feature", async () => {
    const actor = await requirePermission("projects:delete");
    const { id: pid, featured } = z.object({ id, featured: z.boolean() }).parse(raw);
    const p = await getProject(pid);
    if (!p) throw new AppError("not-found", "Project");
    await updateProject(pid, { featured });
    await writeAudit({
      actor,
      action: featured ? "project.feature" : "project.unfeature",
      targetType: "project",
      targetId: pid,
      targetLabel: p.title,
      ...(await requestMeta()),
    });
    if (featured && !p.featured) {
      await emitDirectToPeople({
        personIds: p.studentIds,
        excludeUid: actor.uid,
        type: "project.featured",
        category: "project",
        title: "Your project was featured",
        body: `"${p.title}" is now featured in the EEE project showcase.`,
        href: `/portal/projects/${pid}`,
        actorName: actor.displayName,
        dedupeKey: `project:feature:${pid}:${new Date().toISOString()}`,
      });
    }
    invalidate(p);
  });
}

export async function unpublishProjectAction(raw: unknown) {
  return safeAction("projects.unpublish", async () => {
    const actor = await requirePermission("projects:delete");
    const { id: pid } = z.object({ id }).parse(raw);
    const p = await getProject(pid);
    if (!p) throw new AppError("not-found", "Project");
    if (p.status !== "published") return;
    await updateProject(pid, { status: "approved", featured: false });
    const db = await getDb();
    const people = db.collection<Person>(COLLECTIONS.people);
    for (const sid of p.studentIds) await people.update(sid, { projectCount: inc(-1) });
    await upsertSearchDoc(null, `project_${pid}`);
    await writeAudit({
      actor,
      action: "project.unpublish",
      targetType: "project",
      targetId: pid,
      targetLabel: p.title,
      ...(await requestMeta()),
    });
    await emitDirectToPeople({
      personIds: p.studentIds,
      excludeUid: actor.uid,
      type: "project.status_changed",
      category: "project",
      title: "Project unpublished",
      body: `"${p.title}" was moved off the public showcase.`,
      href: `/portal/projects/${pid}`,
      actorName: actor.displayName,
      dedupeKey: `project:unpublish:${pid}:${new Date().toISOString()}`,
    });
    invalidate(p);
  });
}

export async function republishProjectAction(raw: unknown) {
  return safeAction("projects.republish", async () => {
    const actor = await requirePermission("projects:delete");
    const { id: pid } = z.object({ id }).parse(raw);
    const p = await getProject(pid);
    if (!p) throw new AppError("not-found", "Project");
    if (p.status !== "approved")
      throw new AppError("conflict", "Only approved projects can be published");
    const now = new Date().toISOString();
    await updateProject(pid, { status: "published" });
    const db = await getDb();
    const people = db.collection<Person>(COLLECTIONS.people);
    for (const sid of p.studentIds) await people.update(sid, { projectCount: inc(1) });
    await upsertSearchDoc(projectToSearchDoc({ ...p, status: "published" }, now));
    await writeAudit({
      actor,
      action: "project.publish",
      targetType: "project",
      targetId: pid,
      targetLabel: p.title,
      ...(await requestMeta()),
    });
    await emitDirectToPeople({
      personIds: p.studentIds,
      excludeUid: actor.uid,
      type: "project.status_changed",
      category: "project",
      title: "Project published",
      body: `"${p.title}" is now live on the EEE project showcase.`,
      href: `/portal/projects/${pid}`,
      actorName: actor.displayName,
      dedupeKey: `project:republish:${pid}:${now}`,
    });
    invalidate(p);
  });
}

export async function deleteProjectAction(raw: unknown) {
  return safeAction("projects.delete", async () => {
    const actor = await requirePermission("projects:delete");
    const { id: pid } = z.object({ id }).parse(raw);
    const p = await getProject(pid);
    if (!p) throw new AppError("not-found", "Project");
    if (p.status === "published") {
      const db = await getDb();
      const people = db.collection<Person>(COLLECTIONS.people);
      for (const sid of p.studentIds) await people.update(sid, { projectCount: inc(-1) });
    }
    await deleteProject(pid);
    await dropMediaObject(p.coverPath);
    await upsertSearchDoc(null, `project_${pid}`);
    await writeAudit({
      actor,
      action: "project.delete",
      targetType: "project",
      targetId: pid,
      targetLabel: p.title,
      ...(await requestMeta()),
    });
    invalidate(p);
  });
}
