import { describe, expect, it } from "vitest";

import {
  assignableRoles,
  atLeast,
  can,
  decideRoute,
  homeFor,
  outranks,
  permissionsOf,
} from "./index";

describe("roles", () => {
  it("orders privilege levels", () => {
    expect(atLeast("admin", "teacher")).toBe(true);
    expect(atLeast("teacher", "admin")).toBe(false);
    expect(atLeast("alumni", "student")).toBe(true);
    expect(atLeast(null, "pending")).toBe(false);
  });

  it("limits who can assign what", () => {
    expect(assignableRoles("admin")).toEqual(["student", "alumni", "admin"]);
    // Dormant elevated roles keep the same assignable surface in this release.
    expect(assignableRoles("superadmin")).toEqual(["student", "alumni", "admin"]);
    expect(assignableRoles("masteradmin")).toEqual(["student", "alumni", "admin"]);
    expect(assignableRoles("teacher")).toEqual([]);
  });

  it("outranks strictly, except masteradmin", () => {
    expect(outranks("admin", "admin")).toBe(false);
    expect(outranks("superadmin", "admin")).toBe(true);
    expect(outranks("masteradmin", "masteradmin")).toBe(true);
  });
});

describe("permissions", () => {
  it("branches student vs alumni", () => {
    expect(can("student", "projects:submit")).toBe(true);
    expect(can("alumni", "projects:submit")).toBe(false);
    expect(can("alumni", "opportunities:post")).toBe(true);
    expect(can("student", "opportunities:post")).toBe(false);
    expect(can("student", "news:view-alumni")).toBe(false);
    expect(can("alumni", "news:view-students")).toBe(false);
  });

  it("reserves destructive permissions for masteradmin", () => {
    expect(can("superadmin", "data:hard-delete")).toBe(false);
    expect(can("masteradmin", "data:hard-delete")).toBe(true);
    expect(can("superadmin", "accounts:grant-superadmin")).toBe(false);
  });

  it("lets admin suspend and grant admin in the three-role product", () => {
    expect(can("admin", "accounts:suspend")).toBe(true);
    expect(can("admin", "accounts:grant-admin")).toBe(true);
    expect(can("admin", "accounts:view")).toBe(true);
    expect(can("admin", "settings:edit")).toBe(true);
    expect(can("admin", "data:export")).toBe(true);
    expect(can("admin", "data:hard-delete")).toBe(false);
  });

  it("gives pending nothing", () => {
    expect(permissionsOf("pending")).toEqual([]);
  });

  it("lets students and alumni create and edit own papers, but requires staff to publish", () => {
    for (const role of ["student", "alumni"] as const) {
      expect(can(role, "papers:create")).toBe(true);
      expect(can(role, "papers:edit-own")).toBe(true);
      expect(can(role, "papers:publish")).toBe(false);
      expect(can(role, "papers:edit-any")).toBe(false);
      expect(can(role, "papers:delete")).toBe(false);
    }
    expect(can("pending", "papers:create")).toBe(false);
    expect(can("admin", "papers:publish")).toBe(true);
    expect(can("admin", "papers:edit-any")).toBe(true);
    expect(can("admin", "papers:delete")).toBe(true);
  });
});

describe("route policy", () => {
  it("resolves decisions", () => {
    expect(decideRoute("/people", null)).toBe("public");
    expect(decideRoute("/portal", null)).toBe("sign-in");
    expect(decideRoute("/portal", "pending")).toBe("pending");
    expect(decideRoute("/portal/pending", "pending")).toBe("allow");
    expect(decideRoute("/api/registration/proof", null)).toBe("sign-in");
    expect(decideRoute("/api/registration/proof", "pending")).toBe("allow");
    expect(decideRoute("/api/uploads/image", null)).toBe("sign-in");
    expect(decideRoute("/api/uploads/image", "pending")).toBe("pending");
    expect(decideRoute("/api/uploads/image", "student")).toBe("allow");
    expect(decideRoute("/api/media/event-cover/abc1234567", null)).toBe("public");
    expect(decideRoute("/api/admin/registrations/proof", "pending")).toBe("pending");
    expect(decideRoute("/api/admin/registrations/proof", "teacher")).toBe("forbidden");
    expect(decideRoute("/portal/admin", "teacher")).toBe("forbidden");
    expect(decideRoute("/portal/admin/graduations", null)).toBe("sign-in");
    expect(decideRoute("/portal/admin/graduations", "pending")).toBe("pending");
    expect(decideRoute("/portal/admin/graduations", "student")).toBe("forbidden");
    expect(decideRoute("/portal/admin/graduations", "alumni")).toBe("forbidden");
    expect(decideRoute("/portal/admin/graduations", "teacher")).toBe("forbidden");
    expect(decideRoute("/portal/admin/graduations", "admin")).toBe("allow");
    expect(decideRoute("/portal/admin/settings", "admin")).toBe("allow");
    expect(decideRoute("/portal/admin/settings/", "admin")).toBe("allow");
    expect(decideRoute("/portal/admin/system", "student")).toBe("forbidden");
    expect(decideRoute("/portal/admin/system", "admin")).toBe("allow");
    expect(decideRoute("/portal/admin/research-areas", "admin")).toBe("allow");
    expect(decideRoute("/portal/admin/invites", "admin")).toBe("allow");
    // Notifications are strictly for Student, Alumni, and Teacher (not Admin/Staff).
    expect(decideRoute("/portal/notifications", null)).toBe("sign-in");
    expect(decideRoute("/portal/notifications", "pending")).toBe("pending");
    expect(decideRoute("/portal/notifications", "student")).toBe("allow");
    expect(decideRoute("/portal/notifications", "alumni")).toBe("allow");
    expect(decideRoute("/portal/notifications", "teacher")).toBe("forbidden");
    expect(decideRoute("/portal/notifications", "admin")).toBe("forbidden");
    expect(decideRoute("/portal/notifications", "superadmin")).toBe("forbidden");
    expect(decideRoute("/portal/notifications", "masteradmin")).toBe("forbidden");
    expect(decideRoute("/api/portal/notifications", null)).toBe("sign-in");
    expect(decideRoute("/api/portal/notifications", "pending")).toBe("pending");
    expect(decideRoute("/api/portal/notifications", "student")).toBe("allow");
    expect(decideRoute("/api/portal/notifications", "alumni")).toBe("allow");
    expect(decideRoute("/api/portal/notifications", "teacher")).toBe("forbidden");
    expect(decideRoute("/api/portal/notifications", "admin")).toBe("forbidden");
    expect(decideRoute("/api/portal/notifications", "superadmin")).toBe("forbidden");
    expect(decideRoute("/api/portal/notifications", "masteradmin")).toBe("forbidden");
  });

  it("routes users home by role", () => {
    expect(homeFor("pending")).toBe("/portal/pending");
    expect(homeFor("student")).toBe("/portal");
    expect(homeFor("admin")).toBe("/portal/admin");
  });
});

describe("first-release feature switches", () => {
  it("blocks disabled portal sections for every signed-in role", () => {
    for (const role of ["student", "alumni", "admin", "superadmin", "masteradmin"] as const) {
      expect(decideRoute("/portal/projects", role)).toBe("forbidden");
      expect(decideRoute("/portal/teach/papers", role)).toBe("forbidden");
    }
    expect(decideRoute("/portal/admin/graduations", "student")).toBe("forbidden");
    expect(decideRoute("/portal/admin/settings", "admin")).toBe("allow");
    expect(decideRoute("/portal/admin/system", "admin")).toBe("allow");
  });

  it("still sends anonymous visitors to sign-in and keeps live sections open", () => {
    expect(decideRoute("/portal/projects", null)).toBe("sign-in");
    expect(decideRoute("/portal/profile", "student")).toBe("allow");
    expect(decideRoute("/portal/admin/people", "admin")).toBe("allow");
  });

  it("keeps notifications to students and alumni", () => {
    expect(decideRoute("/portal/notifications", "alumni")).toBe("allow");
    expect(decideRoute("/portal/notifications", "teacher")).toBe("forbidden");
  });
});

describe("switched-off public sections", () => {
  it("answers disabled for projects for everyone", () => {
    for (const role of [null, "student", "admin", "masteradmin"] as const) {
      expect(decideRoute("/projects/x", role)).toBe("disabled");
      expect(decideRoute("/api/projects", role)).toBe("disabled");
    }
  });

  it("leaves achievements, events and gallery public", () => {
    for (const role of [null, "student", "admin", "masteradmin"] as const) {
      expect(decideRoute("/achievements", role)).toBe("public");
      expect(decideRoute("/api/achievements", role)).toBe("public");
      expect(decideRoute("/events", role)).toBe("public");
      expect(decideRoute("/events/some-event", role)).toBe("public");
      expect(decideRoute("/gallery", role)).toBe("public");
      expect(decideRoute("/gallery/some-album", role)).toBe("public");
      expect(decideRoute("/api/events", role)).toBe("public");
    }
  });

  it("leaves the pages the lab keeps untouched", () => {
    for (const path of [
      "/",
      "/leadership",
      "/people/students",
      "/research",
      "/papers",
      "/achievements",
      "/news",
      "/contact",
      "/events",
      "/gallery",
    ])
      expect(decideRoute(path, null)).toBe("public");
  });

  it("hides the matching dashboard sections", () => {
    expect(decideRoute("/portal/events", "student")).toBe("forbidden");
    expect(decideRoute("/portal/admin/events", "admin")).toBe("allow");
    expect(decideRoute("/portal/admin/gallery", "admin")).toBe("allow");
    expect(decideRoute("/api/admin/gallery", "admin")).toBe("allow");
    expect(decideRoute("/portal/admin/news", "admin")).toBe("allow");
  });
});
