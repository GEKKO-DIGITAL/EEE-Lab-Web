import { expect, test, type Page } from "@playwright/test";

async function demoSignIn(page: Page, role: string) {
  const res = await page.request.post("/api/auth/demo", { data: { role } });
  expect(res.ok()).toBeTruthy();
}

const PRIVACY_LEAK_RE =
  /demo-[a-z0-9-]+|pending-\d+|media\/[a-z-]+|registration-proofs|eyJ[\w-]{10,}|uid["']?\s*[:=]/i;

const PUBLIC_PAGES = [
  "/",
  "/leadership",
  "/leadership/advisory-board",
  "/leadership/board-of-directors",
  "/people/teachers",
  "/people/mentors",
  "/people/alumni",
  "/people/students",
  "/research",
  "/resources",
  "/papers",
  "/news",
  "/contact",
];

test.describe("public site", () => {
  test("every public page renders and hydrates without mismatch warnings", async ({ page }) => {
    // Nine pages, each compiled on first visit by the dev server.
    test.setTimeout(180_000);
    const problems: string[] = [];
    page.on("console", (m) => {
      if (/hydrat/i.test(m.text())) problems.push(m.text());
    });
    page.on("pageerror", (e) => {
      if (/hydrat/i.test(e.message)) problems.push(e.message);
    });
    for (const url of PUBLIC_PAGES) {
      const res = await page.goto(url);
      expect(res?.status(), url).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.locator("body").innerText(), url).not.toMatch(PRIVACY_LEAK_RE);
    }
    expect(problems).toEqual([]);
  });

  test("landing shows the lab hero and leadership", async ({ page }) => {
    await page.goto("/");
    // The headline itself is editable in Site settings (another test changes it), so check its shape.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/running students/i).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /dr\. md\. zahid hasan/i }).first()).toBeVisible();
  });

  test("leadership shows the Advisory Board and Board of Directors structure", async ({ page }) => {
    await page.goto("/leadership");
    await expect(page).toHaveURL(/\/leadership\/advisory-board$/);
    await expect(page.getByRole("heading", { level: 1, name: "Advisory Board" })).toBeVisible();
    await expect(page.getByText("Vice-Chancellor", { exact: true })).toBeVisible();
    // Unnamed seats stay hidden.
    await expect(page.getByText(/name pending/i)).toHaveCount(0);

    await page.goto("/leadership/board-of-directors");
    await expect(page.getByRole("heading", { level: 1, name: "Board of Directors" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Joint Directors" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Research Management and Coordination" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Research Personnel" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Chief Research Coordinator" })).toBeVisible();
    await expect(page.getByText("Md. Rasheduzzaman").first()).toBeVisible();
    await expect(page.getByText(/name pending/i)).toHaveCount(0);
  });

  test("running students list shows students and filters by supervisor", async ({ page }) => {
    await page.goto("/people/students");
    await expect(page.locator("main a[href^='/people/']").first()).toBeVisible();
    await page.getByRole("button", { name: /^filter/i }).click();
    await page.getByRole("button", { name: /^supervisor$/i }).click();
    await page.getByRole("option", { name: /dr\. md\. zahid hasan/i }).click();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/supervisor=/);
    await expect(page.getByText(/dr\. md\. zahid hasan/i).first()).toBeVisible();
    await expect(page.locator("main a[href^='/people/']").first()).toBeVisible();
  });

  test("a Joint Director profile shows academic links", async ({ page }) => {
    await page.goto("/people/dr-md-zahid-hasan");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dr. Md. Zahid Hasan");
    await expect(page.getByRole("link", { name: /google scholar/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /orcid/i })).toBeVisible();
  });

  test("events and gallery are public", async ({ page }) => {
    // First visit compiles the newly re-enabled public pages under the e2e dev server.
    test.setTimeout(120_000);
    for (const url of ["/events", "/gallery"]) {
      const res = await page.goto(url, { waitUntil: "domcontentloaded" });
      expect(res?.status(), url).toBe(200);
    }
  });

  test("sections the lab does not use yet return 404", async ({ page }) => {
    for (const url of ["/projects"]) {
      const res = await page.request.get(url);
      expect(res.status(), url).toBe(404);
    }
  });

  test("achievements is publicly reachable", async ({ page }) => {
    test.setTimeout(120_000);
    const res = await page.goto("/achievements", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);
  });

  test("unknown routes show the friendly 404", async ({ page }) => {
    const res = await page.goto("/this/does/not/exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /missing from the lattice/i })).toBeVisible();
  });
});

test.describe("auth + RBAC", () => {
  test("anonymous users are redirected from the portal", async ({ page }) => {
    await page.goto("/portal");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("student lands on the dashboard and cannot open admin", async ({ page }) => {
    await demoSignIn(page, "student");
    await page.goto("/portal");
    await expect(
      page.getByRole("heading", { name: /good (morning|afternoon|evening)/i }),
    ).toBeVisible();
    const res = await page.goto("/portal/admin");
    expect(res?.status()).toBe(403);
    await expect(page.getByRole("heading", { name: /don't have access/i })).toBeVisible();
  });

  test("admin sees the admin overview and member events/gallery stay closed", async ({ page }) => {
    // Admin CMS pages for events/gallery cold-compile on first hit in the e2e dev server.
    test.setTimeout(180_000);
    await demoSignIn(page, "admin");
    await page.goto("/portal/admin", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Admin overview" })).toBeVisible();
    for (const path of ["/portal/admin/events", "/portal/admin/gallery"]) {
      const res = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(res?.status(), path).toBe(200);
    }
    // Middleware-only 403s — no need to wait for a full document load.
    for (const path of ["/portal/events", "/portal/gallery"]) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(403);
    }
  });

  test("students are refused by admin APIs, not just admin pages", async ({ page }) => {
    await demoSignIn(page, "student");
    for (const path of [
      "/api/admin/accounts",
      "/api/admin/registrations",
      "/api/admin/export?collection=people",
    ]) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(403);
      const body = (await res.json()) as { ok: boolean };
      expect(body.ok).toBe(false);
      // Error payloads carry friendly copy only — no stack traces or internals.
      expect(JSON.stringify(body)).not.toMatch(/at .*\.ts|node_modules|Error:/);
    }
  });
});

test.describe("auth forms", () => {
  test("password fields have a show and hide toggle", async ({ page }) => {
    await page.goto("/sign-in");
    const password = page.locator("input[autocomplete='current-password']");
    await password.fill("not-a-real-password");
    await expect(password).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await expect(password).toHaveValue("not-a-real-password");

    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });
});

test.describe("contact", () => {
  test("visitor can send a message and sees a calm confirmation", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/contact", { waitUntil: "domcontentloaded" });
    await page.getByLabel(/your name/i).fill("Playwright Visitor");
    await page.getByRole("textbox", { name: /^email/i }).fill("visitor@example.com");
    await page.getByLabel(/^subject/i).fill("Smoke test enquiry");
    await page
      .getByLabel(/^message/i)
      .fill("Checking that the contact form reaches the inbox end-to-end.");
    await page.getByRole("button", { name: /send/i }).click();
    await expect(page.getByRole("heading", { name: /message sent/i })).toBeVisible({
      timeout: 20_000,
    });
  });
});

test.describe("admin CMS", () => {
  // Superadmin / masteradmin product roles and their features are switched off for this release.
  // test("superadmin edits site settings and the public hero updates", async ({ page }) => {
  //   await demoSignIn(page, "superadmin");
  //   await page.goto("/portal/admin/settings");
  //   const stamp = `Smoke ${Date.now()}`;
  //   await page.getByLabel(/^headline/i).fill(stamp);
  //   await page.getByRole("button", { name: /save settings/i }).click();
  //   await expect(page.getByText(/saved/i).first()).toBeVisible();
  //   await page.goto("/");
  //   await expect(page.getByRole("heading", { level: 1 })).toHaveText(stamp);
  // });
  //
  // test("masteradmin export streams CSV with internal fields stripped", async ({ page }) => {
  //   await demoSignIn(page, "masteradmin");
  //   const res = await page.request.get("/api/admin/export?collection=accounts&format=csv");
  //   expect(res.status()).toBe(200);
  //   expect(res.headers()["content-type"]).toContain("text/csv");
  //   const header = (await res.text()).split("\n")[0] ?? "";
  //   expect(header).toContain("email");
  //   expect(header).not.toMatch(/sessionVersion|providers|photoURL/);
  // });

  test("admin can open accounts", async ({ page }) => {
    await demoSignIn(page, "admin");
    await page.goto("/portal/admin/accounts");
    await expect(page.getByRole("heading", { name: /accounts/i })).toBeVisible();
  });
});
