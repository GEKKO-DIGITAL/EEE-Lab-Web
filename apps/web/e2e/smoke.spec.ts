import { expect, test, type Page } from "@playwright/test";

async function demoSignIn(page: Page, role: string) {
  const res = await page.request.post("/api/auth/demo", { data: { role } });
  expect(res.ok()).toBeTruthy();
}

const PRIVACY_LEAK_RE =
  /demo-[a-z0-9-]+|pending-\d+|media\/[a-z-]+|registration-proofs|eyJ[\w-]{10,}|uid["']?\s*[:=]/i;

function assertNoPrivacyLeaks(text: string) {
  expect(text).not.toMatch(PRIVACY_LEAK_RE);
}

test.describe("public site", () => {
  test("pages hydrate without mismatch warnings", async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => {
      if (/hydrat/i.test(m.text())) problems.push(m.text());
    });
    page.on("pageerror", (e) => {
      if (/hydrat/i.test(e.message)) problems.push(e.message);
    });
    for (const url of ["/", "/events?size=50", "/people?view=grid", "/papers"]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForTimeout(500);
    }
    expect(problems).toEqual([]);
  });

  test("landing page renders key sections", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /research areas|one department/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /all faculty/i })).toBeVisible();
    // No internal identifiers leak into the page.
    const html = await page.content();
    expect(html).not.toMatch(/demo-(student|admin|teacher)/);
  });

  test("landing runs edge to edge on wide screens and shows the animated layer", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/");
    const header = await page.locator("header > div").first().boundingBox();
    expect(header?.width ?? 0).toBeGreaterThan(1700);
    await expect(page.getByText(/currently researching/i)).toBeVisible();
    // Scroll reveals settle: the research grid becomes visible once scrolled to.
    await page.getByRole("heading", { name: /one department/i }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("heading", { name: /one department/i })).toBeVisible();
  });

  test("people directory searches by name and paginates", async ({ page }) => {
    await page.goto("/people/students");
    await expect(page.getByRole("heading", { name: "Students" })).toBeVisible();
    const cards = page
      .locator("main a[href^='/people/']")
      .filter({ hasNot: page.getByRole("navigation") });
    await expect(cards.first()).toBeVisible();
    await page.getByRole("searchbox").fill("sadia");
    await expect(page).toHaveURL(/q=sadia/);
    await expect(page.getByText(/Sadia/).first()).toBeVisible();
    await expect(page.getByText(/no one matches/i)).toHaveCount(0);
  });

  test("lists default to a 10-row table with page sizes and a grid option", async ({ page }) => {
    await page.goto("/people/students");
    const rows = page.locator("main table tbody tr");
    await expect(rows).toHaveCount(10);
    await expect(page.getByText(/Page 1/)).toBeVisible();

    // Next / Previous move between pages without changing the URL filters.
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page.getByText(/Page 2/)).toBeVisible();
    await expect(rows.first()).toBeVisible();
    await page.getByRole("button", { name: "Previous page" }).click();
    await expect(page.getByText(/Page 1/)).toBeVisible();

    // Rows per page: 10 (default), 20, 30, 50. The choice lives in the URL.
    await page.getByRole("combobox", { name: /rows per page/i }).click();
    await expect(page.getByRole("option")).toHaveText(["10", "20", "30", "50"]);
    await page.getByRole("option", { name: "20" }).click();
    await expect(page).toHaveURL(/size=20/);
    await expect(rows).toHaveCount(20);

    // Grid is one click away; table is the default.
    await page.getByRole("radio", { name: "Grid view" }).click();
    await expect(page).toHaveURL(/view=grid/);
    await expect(page.locator("main table")).toHaveCount(0);
    await page.getByRole("radio", { name: "Table view" }).click();
    await expect(page.locator("main table")).toHaveCount(1);

    // Privacy: no internal identifiers in the visible text.
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/demo-|pending-\d|eyJ[\w-]{10,}/);
  });

  test("people are role-coloured profile icons, never photos", async ({ page }) => {
    const colorOf = async (kind: string) =>
      page
        .locator(`main [data-kind="${kind}"]`)
        .first()
        .evaluate((el) => getComputedStyle(el).color);

    await page.goto("/people/students");
    await expect(page.locator('main [data-kind="student"]').first()).toBeVisible();
    await expect(page.locator("main img")).toHaveCount(0);
    const student = await colorOf("student");

    await page.goto("/people/teachers");
    await expect(page.locator('main [data-kind="teacher"]').first()).toBeVisible();
    await expect(page.locator("main img")).toHaveCount(0);
    const teacher = await colorOf("teacher");

    await page.goto("/people/alumni");
    await expect(page.locator('main [data-kind="alumni"]').first()).toBeVisible();
    const alumni = await colorOf("alumni");

    expect(new Set([student, teacher, alumni]).size).toBe(3);
  });

  test("page changes give feedback: first load is calm, later navigation animates", async ({
    page,
  }) => {
    await page.goto("/");
    // The first paint is never animated (keeps the initial load fast).
    await expect(page.locator(".animate-page-in")).toHaveCount(0);
    // Open a page from the "More" group via a direct link on the landing page.
    await page.getByRole("link", { name: /all faculty/i }).click();
    await expect(page).toHaveURL(/\/people\/teachers/);
    await expect(page.locator("main .animate-page-in")).toHaveCount(1);
    // The route trace finishes and hides itself once the page has rendered.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const bar = document.querySelector("div.fixed.top-0 > div.bg-primary");
          return bar ? getComputedStyle(bar).opacity : "missing";
        }),
      )
      .toBe("0");
  });

  test("unknown routes show the friendly 404", async ({ page }) => {
    const res = await page.goto("/this/does/not/exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /couldn't find that page/i })).toBeVisible();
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

  test("admin sees the admin overview with queue badges", async ({ page }) => {
    await demoSignIn(page, "admin");
    await page.goto("/portal/admin");
    await expect(page.getByRole("heading", { name: "Admin overview" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /registration requests/i })).toBeVisible();
    // Sidebar on desktop, "Review all" on mobile — either way the queue is one tap away.
    await expect(page.locator('main a[href^="/portal/admin/registrations"]').first()).toBeVisible();
  });

  test("pending applicants are held on the pending screen", async ({ page }) => {
    await demoSignIn(page, "pending");
    await page.goto("/portal/events");
    await expect(page).toHaveURL(/\/portal\/pending/);
    await expect(
      page.getByRole("heading", { name: /being reviewed|one more step/i }),
    ).toBeVisible();
  });

  test("teacher is refused by admin APIs, not just admin pages", async ({ page }) => {
    await demoSignIn(page, "teacher");
    for (const path of [
      "/api/admin/accounts",
      "/api/admin/registrations",
      "/api/admin/export?collection=people",
    ]) {
      const res = await page.request.get(path);
      expect(res.status(), path).toBe(403);
      const body = (await res.json()) as { ok: boolean; error?: { description?: string } };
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
    await page.goto("/contact");
    await page.getByLabel(/your name/i).fill("Playwright Visitor");
    await page.getByLabel(/^email/i).fill("visitor@example.com");
    await page.getByLabel(/^subject/i).fill("Smoke test enquiry");
    await page
      .getByLabel(/^message/i)
      .fill("Checking that the contact form reaches the inbox end-to-end.");
    await page.getByRole("button", { name: /send/i }).click();
    await expect(page.getByRole("heading", { name: /message sent/i })).toBeVisible();
  });
});

test.describe("admin CMS", () => {
  test("admin approves a registration and the new profile is searchable", async ({ page }) => {
    await demoSignIn(page, "admin");
    await page.goto("/portal/admin/registrations");
    await expect(page.getByRole("heading", { name: /registration/i }).first()).toBeVisible();
    const first = page.getByRole("button", { name: /^approve/i }).first();
    await expect(first).toBeVisible();
    await first.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /^approve/i }).click();
    await expect(page.getByText(/approved as/i).first()).toBeVisible();
    // Nothing rendered to the admin exposes account UIDs or tokens.
    const visible = await page.locator("body").innerText();
    expect(visible).not.toMatch(/pending-\d|demo-admin|eyJ[A-Za-z0-9_-]{20,}/);
  });

  test("applicant uploads proof and the reviewer sees it with every detail", async ({ page }) => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const stem = `e2e-id-${Date.now()}`;
    const name = `${stem}.png`;
    const storedName = `${stem}.webp`;

    // The applicant attaches a photo of their ID on the waiting screen.
    await demoSignIn(page, "pending");
    await page.goto("/portal/pending");
    const uploaded = page.waitForResponse(
      (r) => r.url().includes("/api/registration/proof") && r.ok(),
    );
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name, mimeType: "image/png", buffer: png });
    await uploaded;
    // The dev server compiles routes on first hit, so give the refreshed view room.
    await expect(page.getByText("Proof attached", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(storedName)).toBeVisible();

    // Files are judged by content, not by name or declared type.
    const fake = await page.request.post("/api/registration/proof", {
      multipart: {
        file: {
          name: "id.png",
          mimeType: "image/png",
          buffer: Buffer.from("<script>alert(1)</script>"),
        },
      },
    });
    expect(fake.status()).toBe(422);

    // The reviewer sees the details and the proof in one dialog.
    await demoSignIn(page, "admin");
    await page.goto("/portal/admin/registrations");
    const row = page.locator("div[id^='req-']").filter({ hasText: storedName });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: /^review/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Student ID", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^approve/i })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^decline/i })).toBeVisible();
    const img = dialog.getByRole("img", { name: /proof submitted by/i });
    await expect(img).toBeVisible();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
    const text = await dialog.innerText();
    expect(text).not.toMatch(/demo-|pending-\d|registration-proofs|eyJ[\w-]{10,}/);
  });

  test("proof files are private: anonymous and non-reviewers are refused", async ({ page }) => {
    const anon = await page.request.post("/api/registration/proof", {
      multipart: { file: { name: "a.png", mimeType: "image/png", buffer: Buffer.from([1, 2, 3]) } },
    });
    expect(anon.status()).toBe(401);
    const anonRead = await page.request.get("/api/admin/registrations/proof?uid=pending-0");
    expect(anonRead.status()).toBe(401);

    await demoSignIn(page, "teacher");
    const teacherRead = await page.request.get("/api/admin/registrations/proof?uid=pending-0");
    expect(teacherRead.status()).toBe(403);
    // A member who is already approved cannot use the applicant upload.
    const member = await page.request.post("/api/registration/proof", {
      multipart: { file: { name: "a.png", mimeType: "image/png", buffer: Buffer.from([1, 2, 3]) } },
    });
    expect(member.status()).toBe(403);
  });

  test("superadmin creates a staff invite and the link is shown once", async ({ page }) => {
    await demoSignIn(page, "superadmin");
    await page.goto("/portal/admin/invites");
    await page.getByRole("button", { name: /new invite/i }).click();
    const dialog = page.getByRole("dialog");
    const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@university.edu`;
    await dialog.getByLabel(/email/i).fill(email);
    await dialog.getByRole("button", { name: /create invite/i }).click();
    await expect(page.getByRole("heading", { name: /invite ready/i })).toBeVisible();
    await expect(page.getByText(/\/invite\//)).toBeVisible();
    await page.getByRole("button", { name: /done/i }).click();
    await expect(page.getByRole("cell", { name: email })).toBeVisible();
    // Once dismissed the raw token is gone from the page.
    expect(await page.content()).not.toMatch(/\/invite\/[A-Za-z0-9_-]{16,}/);
  });

  test("superadmin edits site settings and the public hero updates", async ({ page }) => {
    await demoSignIn(page, "superadmin");
    await page.goto("/portal/admin/settings");
    const stamp = `Smoke ${Date.now()}`;
    await page.getByLabel(/^headline/i).fill(stamp);
    await page.getByRole("button", { name: /save settings/i }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(stamp);
  });

  test("masteradmin export streams CSV with internal fields stripped", async ({ page }) => {
    await demoSignIn(page, "masteradmin");
    const res = await page.request.get("/api/admin/export?collection=accounts&format=csv");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    const header = (await res.text()).split("\n")[0] ?? "";
    expect(header).toContain("email");
    expect(header).not.toMatch(/sessionVersion|providers|photoURL/);
  });

  test("admin uploads an event cover and server compresses it without leaking storage paths", async ({
    page,
  }) => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQz0AEwMDAwAAfAAK8hY3sAAAAAElFTkSuQmCC",
      "base64",
    );
    await demoSignIn(page, "admin");
    await page.goto("/portal/admin/events/new");

    const stamp = `Compressed Cover ${Date.now()}`;
    await page.getByLabel(/^title/i).fill(stamp);
    await page.getByLabel(/^starts/i).fill("2027-02-15T10:00");

    const uploadDone = page.waitForResponse(
      (r) => r.url().includes("/api/uploads/image?kind=event-cover") && r.ok(),
    );
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: "banner.png", mimeType: "image/png", buffer: png });
    const uploadRes = await uploadDone;
    const uploadJson = await uploadRes.json();
    expect(uploadJson.ok).toBe(true);
    expect(uploadJson.data.bytes).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect("path" in uploadJson.data).toBe(false);
    expect(JSON.stringify(uploadJson)).not.toContain(".webp");

    const preview = page.getByRole("img", { name: /event cover preview/i });
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);

    await page.getByRole("button", { name: /^publish$/i }).click();
    await expect(page.getByText(/event published/i).first()).toBeVisible({ timeout: 15_000 });

    const visible = await page.locator("body").innerText();
    assertNoPrivacyLeaks(visible);
  });

  test("student submits graduation extension, admin reviews on paginated queue, and masteradmin runs transition without privacy leaks", async ({
    page,
  }) => {
    const privateReason = `Private thesis extension note ${Date.now()} never public`;

    // 1. Student in graduation grace window submits a year-gap extension.
    await demoSignIn(page, "student");
    await page.goto("/portal");
    await expect(page.getByText(/expected graduation:/i)).toBeVisible();
    await page.getByRole("button", { name: /i have a year gap/i }).click();
    const extendDialog = page.getByRole("dialog");
    await extendDialog.getByLabel(/reason/i).fill(privateReason);
    await extendDialog.getByRole("button", { name: /submit extension request/i }).click();
    await expect(page.getByText(/pending review/i).first()).toBeVisible({ timeout: 15_000 });
    assertNoPrivacyLeaks(await page.locator("body").innerText());

    // 2. Public people directory never leaks the private graduation extension reason or internal IDs.
    await page.goto("/people/students");
    const publicText = await page.locator("main").innerText();
    expect(publicText).not.toContain(privateReason);
    assertNoPrivacyLeaks(publicText);

    // 3. Admin reviews the request on cursor-paginated /portal/admin/graduations with AdminTable and ?view= toggle.
    await demoSignIn(page, "admin");
    await page.goto("/portal/admin/graduations");
    await expect(page.locator("main table")).toHaveCount(1);
    await expect(page.getByText(/year-gap extension/i).first()).toBeVisible();

    // Switch to List/Grid view (?view=grid) and back to Table view.
    await page.getByRole("radio", { name: /list view/i }).click();
    await expect(page).toHaveURL(/view=grid/);
    await expect(page.getByText(privateReason)).toBeVisible();
    await page.getByRole("radio", { name: /table view/i }).click();
    await expect(page.locator("main table")).toHaveCount(1);

    // Approve the extension so the student stays active with an extended graduation year.
    await page
      .getByRole("button", { name: /^approve$/i })
      .first()
      .click();
    const confirmDialog = page.getByRole("dialog");
    await confirmDialog.getByRole("button", { name: /confirm approval/i }).click();
    await expect(page.getByText(/expected graduation updated/i).first()).toBeVisible({
      timeout: 15_000,
    });
    assertNoPrivacyLeaks(await page.locator("body").innerText());

    // Reviewed status chip shows the approved request.
    await page.getByRole("radio", { name: /^reviewed$/i }).click();
    await expect(page).toHaveURL(/status=reviewed/);
    await expect(page.getByText(/approved/i).first()).toBeVisible();

    // 4. Masteradmin triggers the shared alumni transition pass on /portal/admin/system.
    await demoSignIn(page, "masteradmin");
    await page.goto("/portal/admin/system");
    await expect(page.getByText(/automated alumni transition/i)).toBeVisible();
    await page.getByRole("button", { name: /run transition now/i }).click();
    await expect(page.getByText(/transitioned|already up to date/i).first()).toBeVisible({
      timeout: 15_000,
    });
    assertNoPrivacyLeaks(await page.locator("body").innerText());
  });
});
