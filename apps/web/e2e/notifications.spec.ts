import { expect, test, type Page } from "@playwright/test";

const PRIVACY_LEAK_RE =
  /demo-[a-z0-9-]+|pending-\d+|media\/[a-z-]+|registration-proofs|eyJ[\w-]{10,}|uid["']?\s*[:=]/i;

async function demoSignIn(page: Page, role: string) {
  const res = await page.request.post("/api/auth/demo", { data: { role } });
  expect(res.ok()).toBeTruthy();
}

test.describe("real-time notifications (Student, Teacher, Alumni only — Admin excluded)", () => {
  test("Admin, Superadmin, Masteradmin, and Pending are strictly excluded from notifications UI, API, and WS", async ({
    page,
  }) => {
    for (const excluded of ["admin", "superadmin", "masteradmin"] as const) {
      await demoSignIn(page, excluded);
      const wsUrls: string[] = [];
      page.on("websocket", (ws) => wsUrls.push(ws.url()));
      await page.goto("/portal/admin");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByTestId("notification-bell")).toHaveCount(0);
      await expect(page.getByRole("link", { name: /^Notifications$/ })).toHaveCount(0);
      expect(wsUrls.filter((u) => u.includes("/api/realtime"))).toHaveLength(0);

      const apiRes = await page.request.get("/api/portal/notifications");
      expect(apiRes.status()).toBe(403);

      const pageRes = await page.goto("/portal/notifications");
      expect(pageRes?.status()).toBe(403);
    }

    await demoSignIn(page, "pending");
    await page.goto("/portal/pending");
    await expect(page.getByTestId("notification-bell")).toHaveCount(0);
    const pendingApi = await page.request.get("/api/portal/notifications");
    expect(pendingApi.status()).toBe(403);
  });

  test("Student, Alumni, and Teacher get bell, WS push, zero HTTP polling, URL filter persistence, and mark-all-read persistence", async ({
    page,
  }) => {
    await demoSignIn(page, "student");
    const notifHttpCalls: string[] = [];
    const studentWsUrls: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/api/portal/notifications")) notifHttpCalls.push(req.url());
    });
    page.on("websocket", (ws) => studentWsUrls.push(ws.url()));

    await page.goto("/portal");
    await expect(page.getByTestId("notification-bell")).toBeVisible();
    await expect(page.getByTestId("notification-badge")).toBeVisible();
    await page.waitForTimeout(1200);

    // Connected to Socket.IO at /api/realtime and ZERO polling HTTP requests
    expect(studentWsUrls.some((u) => u.includes("/api/realtime"))).toBe(true);
    expect(notifHttpCalls).toHaveLength(0);

    // Open bell popover and assert zero privacy leaks
    await page.getByTestId("notification-bell").click();
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
    const popoverText = await page
      .locator("[data-slot='popover-content'], [role='dialog']")
      .first()
      .innerText()
      .catch(async () => page.locator("body").innerText());
    expect(popoverText).not.toMatch(PRIVACY_LEAK_RE);

    // Navigate to full notification center, verify URL-synced category filter & privacy
    await page.getByRole("link", { name: "View all notifications" }).click();
    await expect(page).toHaveURL(/\/portal\/notifications/);
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();

    const newsBtn = page.getByRole("button", { name: "News & Notices", exact: true });
    await newsBtn.click();
    await expect(page).toHaveURL(/category=news/);
    await page.reload();
    await expect(page).toHaveURL(/category=news/);
    await expect(page.getByRole("button", { name: "News & Notices", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const mainText = await page.locator("main").innerText();
    expect(mainText).not.toMatch(PRIVACY_LEAK_RE);

    // Mark all read persists across reload
    const markAllBtn = page.getByRole("button", { name: /Mark all read/i });
    if (await markAllBtn.isEnabled()) {
      await markAllBtn.click();
      await expect(page.getByTestId("notification-badge")).toHaveCount(0);
      await page.reload();
      await expect(page.getByTestId("notification-badge")).toHaveCount(0);
    }

    // Teacher & Alumni also have bell + notifications API access
    for (const role of ["teacher", "alumni"] as const) {
      await demoSignIn(page, role);
      await page.goto("/portal");
      await expect(page.getByTestId("notification-bell")).toBeVisible();
      const apiRes = await page.request.get("/api/portal/notifications");
      expect(apiRes.status()).toBe(200);
    }
  });

  test("Admin publishing a student-only notice pushes live over Socket.IO to Student without reload and isolates Alumni", async ({
    browser,
  }) => {
    const studentCtx = await browser.newContext();
    const alumniCtx = await browser.newContext();
    const adminCtx = await browser.newContext();
    try {
      const studentPage = await studentCtx.newPage();
      const alumniPage = await alumniCtx.newPage();
      const adminPage = await adminCtx.newPage();

      await demoSignIn(studentPage, "student");
      await demoSignIn(alumniPage, "alumni");
      await demoSignIn(adminPage, "admin");

      await studentPage.goto("/portal");
      await alumniPage.goto("/portal");
      await expect(studentPage.getByTestId("notification-bell")).toBeVisible();
      await expect(alumniPage.getByTestId("notification-bell")).toBeVisible();

      // Publish a students-only notice as Admin
      const title = `E2E Live Lab Notice ${Date.now()}`;
      await adminPage.goto("/portal/admin/news/new");
      await adminPage.getByLabel(/Title/i).fill(title);
      await adminPage.getByLabel(/Summary|Excerpt/i).fill("Lab safety briefing at 2 PM.");
      await adminPage.getByLabel(/Body|Content/i).fill("All undergraduate students please attend.");

      const audienceSelect = adminPage.getByLabel(/Audience/i);
      if (await audienceSelect.isVisible().catch(() => false)) {
        await audienceSelect.selectOption("students").catch(async () => {
          await audienceSelect.click();
          await adminPage.getByRole("option", { name: /Student/i }).click();
        });
      }
      await adminPage.getByRole("button", { name: /Publish/i }).click();

      // Student receives live toast without reload
      await expect(studentPage.getByText(title)).toBeVisible({ timeout: 8000 });
      // Alumni does NOT receive student-only notice
      await alumniPage.waitForTimeout(800);
      await expect(alumniPage.getByText(title)).toHaveCount(0);
    } finally {
      await studentCtx.close();
      await alumniCtx.close();
      await adminCtx.close();
    }
  });
});
