import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { apiUser, PASSWORD, RAZORPAY_SECRET, signHmac, uiLogin, uniqueEmail, verificationToken, withDb } from "./helpers.js";

test.describe.configure({ mode: "serial" });

const email = uniqueEmail("main");
let resumeUrl = "";

test("sign up enforces strong passwords and asks to verify email", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Ujjwal Test");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("doesn't meet all the rules");

  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  // can't log in before verifying
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toContainText("verify your email");
});

test("verification link works once, then login reaches the dashboard", async ({ page }) => {
  const token = await verificationToken(email);
  await page.goto(`/verify-email?token=${token}`);
  await expect(page.getByRole("heading", { name: "Email verified" })).toBeVisible();
  await page.goto(`/verify-email?token=${token}`);
  await expect(page.getByRole("heading", { name: "Link didn't work" })).toBeVisible();

  await uiLogin(page, email);
  await expect(page.getByRole("heading", { name: "Hi Ujjwal, your resumes." })).toBeVisible();
});

test("build a resume: autosave, link safety, labelled links, ATS check and design", async ({ page }) => {
  await uiLogin(page, email);
  await page.getByRole("button", { name: "New resume" }).first().click();
  await page.getByLabel("Name").fill("E2E Backend");
  await page.getByRole("button", { name: "Create resume" }).click();
  await page.waitForURL("**/resume/**");
  resumeUrl = page.url();

  await page.getByLabel("Role you want").fill("Java Developer");
  await page.getByLabel("Summary").fill("Backend developer who builds Spring Boot APIs. Cut response times by 40% for 2,000 users during an internship. Looking for a junior backend role in a product team.");
  await expect(page.getByText(/^Saved/)).toBeVisible({ timeout: 15000 });

  // a dangerous link is refused by the server and the user is told why
  await page.getByRole("button", { name: "2 Contact" }).click();
  await page.getByLabel("GitHub").fill("javascript:alert(1)");
  await expect(page.getByText("Links must start with http:// or https://")).toBeVisible({ timeout: 15000 });
  await page.getByLabel("GitHub").fill("github.com/e2e-user");
  await page.getByLabel("LinkedIn").fill("linkedin.com/in/e2e-user");
  await page.getByLabel("Phone").fill("+91 98765 43210");
  await expect(page.getByText(/^Saved/)).toBeVisible({ timeout: 15000 });

  // the preview shows short labels, not full URLs
  const preview = page.locator(".sheet").first();
  await expect(preview.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/e2e-user");
  await expect(preview.getByText("github.com/e2e-user")).toHaveCount(0);

  // ATS check reacts to a job description
  await page.getByRole("tab", { name: /Check/ }).click();
  await expect(page.getByText(/out of 100/).or(page.getByLabel(/Score \d+ out of 100/))).toBeVisible();
  await page.getByLabel("Job description").fill("Java developer with Spring Boot, Kafka and Docker");
  await expect(page.getByText("Keyword match:")).toBeVisible();
  await expect(page.locator("li", { hasText: /^kafka$/ })).toBeVisible();

  // design: free layout works, premium ones are locked
  await page.getByRole("tab", { name: "Design" }).click();
  await page.getByRole("button", { name: "Sidebar layout" }).click();
  await expect(page.getByRole("button", { name: "Executive layout, needs Premium" })).toBeVisible();
  await page.getByRole("button", { name: "Sans font" }).click();
  await page.getByRole("button", { name: "Move Projects up" }).click();
  await expect(page.getByText(/^Saved/)).toBeVisible({ timeout: 15000 });
});

test("AI job match: asks first, then shows the evidence (the AI is replaced by a fake)", async ({ page }) => {
  await page.route("**/api/ai/allowance", (route) => route.fulfill({ json: { enabled: true, used: 0, limit: 3 } }));
  await page.route("**/api/ai/job-match", (route) =>
    route.fulfill({
      json: {
        match: {
          jobTitle: "Java Developer", score: 64, resumeShortened: false,
          parts: [{ id: "skills", label: "Skills", score: 64, weight: 45, reason: "1 of 2 found" }],
          items: [
            { name: "Spring Boot", kind: "skill", required: true, status: "match", evidence: "builds Spring Boot APIs" },
            { name: "Kafka", kind: "skill", required: true, status: "not_found", evidence: "" },
          ],
          advice: [{ section: "summary", text: "Name the role you want first." }],
        },
        allowance: { enabled: true, used: 1, limit: 3 },
      },
    })
  );
  await uiLogin(page, email);
  await page.goto(resumeUrl);
  await page.getByRole("tab", { name: /Check/ }).click();
  await page.getByLabel("Job description").fill("We need a Java developer who knows Spring Boot, Kafka and Docker well.");
  const button = page.getByRole("button", { name: "Compare with AI" });
  await expect(button).toBeDisabled();
  await page.getByLabel(/Send my resume text/).check();
  const sent = page.waitForRequest("**/api/ai/job-match");
  await button.click();
  expect((await sent).postDataJSON()).toMatchObject({ resumeId: resumeUrl.split("/resume/")[1], consent: true });
  await expect(page.getByText("64/100")).toBeVisible();
  await expect(page.getByText("“builds Spring Boot APIs”")).toBeVisible();
  await expect(page.getByText("2 of 3 left today")).toBeVisible();
});

test("AI wording: nothing changes until it is chosen, and an older copy can be restored", async ({ page }) => {
  await page.route("**/api/ai/allowance", (route) => route.fulfill({ json: { enabled: true, used: 0, limit: 3 } }));
  await page.route("**/api/ai/improve", (route) =>
    route.fulfill({
      json: {
        suggestions: [{ text: "Backend developer who builds Kafka services.", warnings: ["\"Kafka\" is not in your text."] }],
        allowance: { enabled: true, used: 1, limit: 3 },
      },
    })
  );
  await uiLogin(page, email);
  await page.goto(resumeUrl);
  const summary = page.getByLabel("Summary");
  const before = await summary.inputValue();
  await page.getByRole("button", { name: "Improve with AI" }).click();
  await page.getByLabel(/Send this text/).check();
  await page.getByRole("button", { name: "Suggest wording" }).click();
  await expect(page.getByText("is not in your text")).toBeVisible();
  await expect(summary).toHaveValue(before);
  await page.getByRole("button", { name: "Use this" }).click();
  await expect(summary).toHaveValue("Backend developer who builds Kafka services.");
  await expect(page.getByText(/^Saved/)).toBeVisible({ timeout: 15000 });

  await page.getByRole("button", { name: "Older copies" }).click();
  await page.getByRole("button", { name: /Restore the copy/ }).first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(summary).toHaveValue(before);
  await page.reload();
  await expect(summary).toHaveValue(before);
});

test("application tracker: add a job, move it, delete it", async ({ page }) => {
  await uiLogin(page, email);
  await page.getByRole("link", { name: "Applications" }).click();
  await page.getByRole("button", { name: "Add a job" }).click();
  await page.getByLabel("Job title").fill("Java Developer");
  await page.getByLabel("Company").fill("Finly Labs");
  await page.getByLabel("Link to the advert").fill("javascript:alert(1)");
  await page.getByLabel("Follow up on").fill("2026-01-02");
  await page.getByLabel("Resume used").selectOption({ label: "E2E Backend" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("http");
  await page.getByLabel("Link to the advert").fill("finly.example/jobs/1");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("1 follow-up is due.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Open the job advert/ })).toHaveAttribute("href", "https://finly.example/jobs/1");

  const moved = page.waitForResponse((r) => r.url().includes("/api/applications/") && r.request().method() === "PUT");
  await page.getByLabel("Status of Java Developer at Finly Labs").selectOption("interview");
  expect((await moved).ok()).toBe(true);
  await page.reload();
  await expect(page.getByRole("region", { name: "Interview" }).getByText("Finly Labs")).toBeVisible();

  await page.getByRole("button", { name: /^Delete Java Developer/ }).click();
  await page.getByRole("button", { name: "Delete job" }).click();
  await expect(page.getByRole("heading", { name: "No jobs yet" })).toBeVisible();
});

test("cover letter: saves by itself, also when leaving straight away, and becomes a PDF with text", async ({ page }) => {
  await uiLogin(page, email);
  await page.getByRole("link", { name: "Cover letters" }).click();
  await page.getByRole("button", { name: "Blank letter" }).click();
  await page.getByLabel("Name").fill("For Finly");
  await page.getByLabel("Letter", { exact: true }).fill("Dear Hiring Team,\n\nI build Spring Boot APIs.");
  await page.getByRole("link", { name: "Applications" }).click();
  await page.getByRole("link", { name: "Cover letters" }).click();
  await expect(page.getByLabel("Letter", { exact: true })).toHaveValue("Dear Hiring Team,\n\nI build Spring Boot APIs.");

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "PDF" }).click()]);
  expect(download.suggestedFilename()).toBe("For Finly.pdf");
  const hex = [..."Hiring Team"].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")).join("");
  expect(readFileSync(await download.path()).toString("latin1")).toContain(hex);
});

test("download a PDF with clickable links", async ({ page }) => {
  await uiLogin(page, email);
  await page.goto(resumeUrl);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PDF", exact: true }).click(),
  ]);
  const path = await download.path();
  const pdf = readFileSync(path);
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  expect(pdf.toString("latin1")).toContain("https://github.com/e2e-user");
  // the PDF holds real text (written as UTF-16 hex), not only a picture of it
  const hex = [..."Java Developer"].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")).join("");
  expect(pdf.toString("latin1")).toContain(hex);
});

test("Word download, then the same file imported as a new resume (the AI answer is a fake)", async ({ page }) => {
  await uiLogin(page, email);
  await page.goto(resumeUrl);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Word", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.docx$/);
  const file = readFileSync(await download.path());
  expect(file.subarray(0, 2).toString()).toBe("PK");

  await page.route("**/api/ai/allowance", (route) => route.fulfill({ json: { enabled: true, used: 0, limit: 3 } }));
  const notes = ["Compare each section with your file."];
  await page.route("**/api/ai/import", (route) =>
    route.fulfill({ status: 201, json: { resumeId: resumeUrl.split("/resume/")[1], notes, allowance: { enabled: true, used: 1, limit: 3 } } })
  );
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Import a file" }).click();
  await page.getByLabel("Resume file").setInputFiles({ name: "My CV.docx", mimeType: "application/zip", buffer: file });
  await page.getByLabel(/Send the text of this file/).check();
  await page.getByRole("button", { name: "Import resume" }).click();
  await expect(page.getByText(notes[0])).toBeVisible();
  await page.getByRole("link", { name: /Open and check it/ }).click();
  await expect(page).toHaveURL(resumeUrl);
});

test("the last edit is kept when leaving the editor straight after typing", async ({ page }) => {
  await uiLogin(page, email);
  await page.goto(resumeUrl);
  await page.getByLabel("Resume name").fill("Renamed at the last second");
  await page.getByRole("link", { name: "Back to resumes" }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByRole("link", { name: "Open Renamed at the last second" })).toBeVisible();
});

test("public link: works for strangers, hides private data, can be turned off", async ({ page, browser }) => {
  await uiLogin(page, email);
  await page.goto(resumeUrl);
  await page.getByRole("button", { name: /Share/ }).click();
  await page.getByRole("switch", { name: "Public link" }).click();
  const link = await page.getByLabel("Link", { exact: true }).inputValue();
  expect(link).toMatch(/\/r\/[A-Za-z0-9_-]{12}$/);

  const stranger = await browser.newContext();
  const pub = await stranger.newPage();
  const apiCall = pub.waitForResponse((r) => r.url().includes("/api/public/resumes/"));
  await pub.goto(link);
  const body = await (await apiCall).json();
  expect(body.userId).toBeUndefined();
  expect(body.id).toBeUndefined();
  await expect(pub.getByText("Java Developer").first()).toBeVisible();

  await page.getByRole("switch", { name: "Public link" }).click();
  await expect(page.getByText("Public link is off")).toBeVisible();
  await pub.reload();
  await expect(pub.getByRole("heading", { name: "This resume isn't available" })).toBeVisible();
  await stranger.close();
});

test("portfolio: private until published, hides the phone and email, can be turned off", async ({ page, browser }) => {
  await uiLogin(page, email);
  await page.goto("/portfolio");
  const address = `e2e-${Date.now()}`;
  await page.getByLabel("Address").fill(address);
  const stranger = await browser.newContext();
  const pub = await stranger.newPage();
  await pub.goto(`/p/${address}`);
  await expect(pub.getByRole("heading", { name: "This page isn't available" })).toBeVisible();

  await page.getByRole("radio", { name: "Night" }).check({ force: true });
  await page.getByRole("button", { name: "Publish page" }).click();
  await expect(page.getByLabel("Your page is live")).toHaveValue(new RegExp(`/p/${address}$`));
  const answer = pub.waitForResponse((r) => r.url().includes("/api/public/portfolios/"));
  await pub.reload();
  const body = await (await answer).json();
  expect(body.design).toBe("night");
  expect([body.email, body.phone, body.photo, body.userId, body.resumeId]).toEqual([null, null, null, undefined, undefined]);
  await expect(pub.getByRole("heading", { level: 1, name: body.fullName })).toBeVisible();

  await page.getByRole("button", { name: "Turn the page off" }).click();
  await expect(page.getByRole("button", { name: "Publish page" })).toBeVisible();
  await pub.reload();
  await expect(pub.getByRole("heading", { name: "This page isn't available" })).toBeVisible();
  await stranger.close();
});

test("another user can't open someone else's resume", async ({ page, request }) => {
  const other = await apiUser(request, "intruder");
  const id = resumeUrl.split("/resume/")[1];
  const res = await request.get(`/api/resumes/${id}`, { headers: { Authorization: `Bearer ${other.token}` } });
  expect(res.status()).toBe(404);
  const del = await request.delete(`/api/resumes/${id}`, { headers: { Authorization: `Bearer ${other.token}` } });
  expect(del.status()).toBe(404);

  await uiLogin(page, other.email);
  await page.goto(resumeUrl);
  await page.waitForURL("**/dashboard");
});

test("session survives a reload, logout really ends it", async ({ page }) => {
  await uiLogin(page, email);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Hi Ujjwal, your resumes." })).toBeVisible();

  const cookies = await page.context().cookies();
  const refresh = cookies.find((c) => c.name === "rb_refresh");
  expect(refresh.httpOnly).toBe(true);
  expect(refresh.sameSite).toBe("Strict");
  const inStorage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(inStorage).not.toMatch(/eyJ/); // no JWT in web storage

  await page.getByRole("button", { name: "Ujjwal Test" }).click();
  // wait for the logout to finish: opening a page sooner would cancel the request
  const loggedOut = page.waitForResponse("**/api/auth/logout");
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await loggedOut;
  await page.goto("/dashboard");
  await page.waitForURL("**/login");

  // the old refresh token no longer works
  const res = await page.request.post("/api/auth/refresh", { headers: { Cookie: `rb_refresh=${refresh.value}` } });
  expect(res.status()).toBe(401);
});

test("no activity logs out after 30 minutes, unless Keep me logged in is ticked", async ({ page, request }) => {
  const user = await apiUser(request, "idle");
  const daysLeft = async () => {
    const cookie = (await page.context().cookies()).find((c) => c.name === "rb_refresh");
    return (cookie.expires - Date.now() / 1000) / 86400;
  };
  await page.clock.install();

  await uiLogin(page, user.email);
  expect(await daysLeft()).toBeLessThan(0.03); // about 35 minutes
  await page.clock.fastForward("29:30");
  await expect(page.getByText("You'll be logged out in a minute")).toBeVisible();
  await page.clock.fastForward("01:00");
  await page.waitForURL("**/login");
  await expect(page.getByText("You were logged out because there was no activity.")).toBeVisible();

  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Keep me logged in").check();
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard");
  expect(await daysLeft()).toBeGreaterThan(6.9);
  await page.clock.fastForward("02:00:00");
  await expect(page).toHaveURL(/dashboard/);
});

test("payment: forged signature is refused, valid one unlocks Premium", async ({ page, request }) => {
  test.skip(!RAZORPAY_SECRET, "RAZORPAY_KEY_SECRET not configured");
  const user = await apiUser(request, "payer");
  const orderId = `order_e2e_${Date.now()}`;
  await withDb((db) =>
    db.collection("payments").insertOne({ userId: user.id, razorpayOrderId: orderId, amount: 99900, currency: "INR", planType: "premium", status: "created" })
  );
  const auth = { Authorization: `Bearer ${user.token}` };

  const forged = await request.post("/api/payment/verify", {
    headers: auth,
    data: { razorpay_order_id: orderId, razorpay_payment_id: "pay_fake", razorpay_signature: "0".repeat(64) },
  });
  expect(forged.status()).toBe(400);

  const ok = await request.post("/api/payment/verify", {
    headers: auth,
    data: { razorpay_order_id: orderId, razorpay_payment_id: "pay_e2e", razorpay_signature: signHmac(orderId, "pay_e2e") },
  });
  expect(ok.status()).toBe(200);

  await uiLogin(page, user.email);
  await expect(page.getByRole("link", { name: "Premium" })).toBeVisible();
});

test("five wrong passwords lock the account", async ({ page, request }) => {
  const user = await apiUser(request, "locked");
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("Password", { exact: true }).fill("Wrong!Pass" + i);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
  }
  await expect(page.getByRole("alert")).toContainText("locked");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toContainText("Try again in");
});

test("forgot password never reveals whether an email has an account", async ({ page }) => {
  for (const address of [email, uniqueEmail("nobody")]) {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(address);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    await expect(page.locator("main")).toContainText("has an account, we've sent it a link");
  }
});

test.afterAll(async () => {
  // remove everything the tests created
  await withDb(async (db) => {
    const users = await db.collection("users").find({ email: /^e2e-/ }).toArray();
    const ids = users.map((u) => u._id.toString());
    await db.collection("resumes").deleteMany({ userId: { $in: ids } });
    await db.collection("refresh_tokens").deleteMany({ userId: { $in: ids } });
    await db.collection("payments").deleteMany({ userId: { $in: ids } });
    await db.collection("users").deleteMany({ email: /^e2e-/ });
  });
});

test("editor: preview stays in view and the editor can be hidden", async ({ page, request }) => {
  const user = await apiUser(request, "layout");
  await uiLogin(page, user.email);
  await page.getByRole("button", { name: "New resume" }).first().click();
  await page.getByLabel("Name").fill("Layout check");
  await page.getByRole("button", { name: "Create resume" }).click();
  await page.waitForURL("**/resume/**");
  await page.getByRole("button", { name: "8 Languages and interests" }).click();
  const sheet = page.locator(".sheet").first();
  const before = await sheet.boundingBox();
  await page.mouse.move(200, 600);
  await page.mouse.wheel(0, 3000);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect((await sheet.boundingBox()).y).toBe(before.y);

  await page.getByRole("button", { name: "Hide editor" }).click();
  await expect(page.getByRole("button", { name: "Next: Contact" })).toBeHidden();
  expect((await sheet.boundingBox()).width).toBeGreaterThan(before.width);
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Hide editor" })).toBeVisible();
});
