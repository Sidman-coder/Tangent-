import { test, expect, hasSession, storageFor, watch, closeDailyQuestion, type Page } from "./helpers";

// Bug bash journeys 2, 3, 4 and 7, as B, on a phone and a laptop. These make
// real AI calls (counted in docs/bugbash/AI-SPEND.md). Home's answers vary, so
// `drive` plays each turn the way a student in a hurry would: Skip or "Stop and
// plan" on questions, Confirm on a preview. Every task and project a test makes
// is removed at the end, so B stays a fresh account.
//   2  typing a task on Home → it lands on the calendar
//   3  a question → "Plan this into my calendar" → the brief → Confirm → a project
//   4  the same plan left unconfirmed → the draft pill on another page → Confirm
//   7  on that project: rename, finish the round → the round review → Round 2 →
//      the project's ask box answers
// Voice capture with real words is a phone check (D26).
type Task = { id: string; title: string; date: string; completed?: boolean; planId?: string | null };
type Plan = { id: string; title: string; description?: string };

export async function snapshot(page: Page): Promise<{ tasks: Task[]; plans: Plan[] }> {
  const t = (await (await page.request.get("/api/tasks")).json()) as { tasks: Task[] };
  const p = (await (await page.request.get("/api/plans")).json()) as { plans: Plan[] };
  return { tasks: t.tasks, plans: p.plans };
}

/** Remove what a test made: projects (with their steps) and loose tasks. */
export async function cleanUp(page: Page, before: { tasks: Task[]; plans: Plan[] }) {
  const now = await snapshot(page);
  const oldPlans = new Set(before.plans.map((p) => p.id));
  const oldTasks = new Set(before.tasks.map((t) => t.id));
  for (const p of now.plans.filter((p) => !oldPlans.has(p.id))) {
    await page.request.post("/api/plans", { data: { action: "delete", planId: p.id, deleteTasks: true } });
  }
  const left = (await snapshot(page)).tasks.filter((t) => !oldTasks.has(t.id));
  for (const t of left) await page.request.post("/api/tasks", { data: { action: "delete_task", id: t.id } });
}

/** Send on Home and play turns until something lands or `stopAt` shows. */
async function drive(page: Page, words: string, opts: { stopAtPreview?: boolean; log: string[] }) {
  const box = page.getByRole("textbox", { name: /What do you want to add\?|Reply to Tangent/ }).first();
  await box.fill(words);
  await box.press("Enter");
  return play(page, opts);
}

/** Confirm on a draft: the small preview card, or the plan brief (Brief | Calendar). */
const CONFIRM = ".preview-card-btn.is-primary:has-text('Confirm'), .plan-brief-actions button:has-text('Confirm')";

export async function play(page: Page, opts: { stopAtPreview?: boolean; log: string[] }): Promise<string> {
  const deadline = Date.now() + 150_000;
  const group = page.getByRole("group", { name: /Tangent's question|Tangent's questions|Keep going or plan now/ }).first();
  // Polled, not raced: a locator handler (the daily question) firing inside
  // five parallel waits left them hanging (D41). First match in this order wins.
  const states: [string, ReturnType<Page["locator"]>][] = [
    ["preview", page.locator(CONFIRM).first()],
    ["asking", group],
    // Round 7: discovery asks in the talk; a student in a hurry skips to the plan.
    ["discovery", page.getByRole("button", { name: "skip and plan it anyway" }).last()],
    ["confirm", page.getByRole("alertdialog", { name: "Confirm" }).first()],
    ["plan-this", page.getByRole("button", { name: "Plan this into my calendar" }).last()],
    ["settled", page.locator(".add-done, .preview-card.is-done, .add-status.is-error").first()],
  ];
  const daily = page.getByRole("dialog", { name: "One question" });
  await page.waitForTimeout(1_000);
  let waited = 0;
  while (Date.now() < deadline) {
    if (await daily.isVisible().catch(() => false)) {
      await daily.getByRole("button", { name: "Not now" }).click({ timeout: 5_000 }).catch(() => undefined);
      continue;
    }
    let state = "";
    for (const [name, loc] of states) {
      if (await loc.isVisible().catch(() => false)) { state = name; break; }
    }
    if (!state) {
      if ((waited += 500) > 90_000) break;
      await page.waitForTimeout(500);
      continue;
    }
    waited = 0;
    opts.log.push(state);
    if (state === "settled" || state === "plan-this") return state;
    if (state === "preview") {
      if (opts.stopAtPreview) return state;
      await page.locator(CONFIRM).first().click();
      await expect(page.locator(".preview-card.is-done, .add-done, .plan-brief-done").first()).toBeVisible({ timeout: 60_000 });
      return "confirmed";
    }
    if (state === "discovery") {
      await page.getByRole("button", { name: "skip and plan it anyway" }).last().click();
      await page.waitForTimeout(1_000);
      continue;
    }
    if (state === "confirm") {
      await page.getByRole("alertdialog", { name: "Confirm" }).getByRole("button", { name: "Confirm" }).click();
      await page.waitForTimeout(1_000);
      continue;
    }
    // Questions: plan with what it has.
    const plan = group.getByRole("button", { name: /Stop and plan|Plan now/ });
    if (await plan.count()) await plan.first().click();
    else await group.getByRole("button", { name: /Skip for now|Skip/ }).first().click();
    await expect(group).toBeHidden({ timeout: 90_000 }).catch(() => undefined);
  }
  opts.log.push("timeout");
  return "timeout";
}

test.describe("AI journeys 2, 3, 4, 7", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B"), actionTimeout: 30_000 });
  test.beforeEach(({ page }) => closeDailyQuestion(page));

  test("2: typing a task on Home puts it on the calendar", async ({ page }) => {
    test.setTimeout(240_000);
    const seen = watch(page);
    const before = await snapshot(page);
    const log: string[] = [];
    try {
      await page.goto("/", { waitUntil: "networkidle" });
      const end = await drive(page, "Study for my chemistry quiz on Thursday at 4pm for 45 minutes", { log });
      console.log("j2 states:", log.join(" → "), "end:", end);
      await expect.poll(async () => (await snapshot(page)).tasks.filter((t) => !before.tasks.some((b) => b.id === t.id) && /chem/i.test(t.title)).length, { timeout: 30_000 }).toBeGreaterThan(0);
      expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
    } finally {
      await cleanUp(page, before);
    }
  });

  test("3 + 7: talk first → Plan this → brief → Confirm; then the project", async ({ page }) => {
    test.setTimeout(600_000);
    const seen = watch(page);
    const before = await snapshot(page);
    const log: string[] = [];
    try {
      await page.goto("/", { waitUntil: "networkidle" });
      let end = await drive(page, "How do I get better at public speaking? I get nervous presenting in class.", { log });
      if (end === "plan-this") {
        await page.getByRole("button", { name: "Plan this into my calendar" }).last().click();
        end = await play(page, { log });
      }
      console.log("j3 states:", log.join(" → "), "end:", end);
      expect(end, `j3 ended at ${end}`).toBe("confirmed");
      let made: Plan | undefined;
      await expect.poll(async () => (made = (await snapshot(page)).plans.find((p) => !before.plans.some((b) => b.id === p.id))), { timeout: 30_000 }).toBeTruthy();
      expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses], "journey 3 errors").toEqual([]);

      // Journey 7 on that project.
      const plan = made!;
      await page.goto(`/projects/${plan.id}`, { waitUntil: "networkidle" });
      const name = page.getByRole("textbox", { name: "Project name" });
      await expect(name).toHaveValue(plan.title);
      const renamed = `${plan.title.slice(0, 60)} (J7)`;
      await name.fill(renamed);
      await name.press("Enter");
      await expect.poll(async () => (await snapshot(page)).plans.find((p) => p.id === plan.id)?.title).toBe(renamed);
      await page.reload({ waitUntil: "networkidle" });
      await expect(name).toHaveValue(renamed);

      // Ask box on the project answers.
      const ask = page.getByRole("textbox", { name: `Ask about ${renamed}` });
      await ask.fill("What should I do first?");
      await ask.press("Enter");
      await expect(page.locator(".project-ask .inline-ask-line.is-assistant").first()).toBeVisible({ timeout: 60_000 });
      const reply = (await page.locator(".project-ask .inline-ask-line.is-assistant").first().innerText()).trim();
      console.log("j7 ask reply:", reply.slice(0, 160));
      expect(reply.length).toBeGreaterThan(10);

      // Finish the round: every step done (through the API, as ticking each one
      // would), then the review sheet opens by itself → Round 2.
      const steps = (await snapshot(page)).tasks.filter((t) => t.planId === plan.id && !t.completed);
      for (const t of steps) await page.request.post("/api/tasks", { data: { action: "toggle_task", id: t.id } });
      await page.reload({ waitUntil: "networkidle" });
      const sheet = page.getByRole("dialog", { name: /Round \d+ review/ });
      const auto = await sheet.waitFor({ timeout: 15_000 }).then(() => true).catch(() => false);
      log.push(auto ? "sheet-auto" : "sheet-manual");
      if (!auto) await page.getByRole("button", { name: /I've finished this round|Plan round \d+/ }).first().click();
      await expect(sheet).toBeVisible();
      for (let i = 0; i < 8; i++) {
        const start = sheet.getByRole("button", { name: /^Start round \d+/ });
        if (await start.isVisible().catch(() => false)) break;
        const skip = sheet.getByRole("button", { name: "Skip", exact: true });
        if (await skip.isVisible().catch(() => false)) { await skip.click(); continue; }
        await page.waitForTimeout(2_000);
      }
      const start = sheet.getByRole("button", { name: /^Start round \d+/ });
      await expect(start).toBeEnabled({ timeout: 90_000 });
      const label = (await start.innerText()).trim();
      await start.click();
      await expect(sheet.getByRole("button", { name: "Done", exact: true })).toBeVisible({ timeout: 60_000 });
      const round2 = (await snapshot(page)).tasks.filter((t) => t.planId === plan.id && !t.completed);
      console.log("j7:", label, "→", round2.length, "new steps; states:", log.join(" → "));
      expect(round2.length).toBeGreaterThan(0);
      await sheet.getByRole("button", { name: "Done", exact: true }).click();
      await expect(sheet).toBeHidden();
      expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
    } finally {
      await cleanUp(page, before);
    }
  });

  test("4: an unconfirmed plan waits as a draft pill on another page", async ({ page }) => {
    test.setTimeout(400_000);
    const seen = watch(page);
    const before = await snapshot(page);
    const log: string[] = [];
    try {
      await page.goto("/", { waitUntil: "networkidle" });
      let end = await drive(page, "Plan a 2 week routine to practise guitar, 20 minutes a day", { stopAtPreview: true, log });
      if (end === "plan-this") {
        await page.getByRole("button", { name: "Plan this into my calendar" }).last().click();
        end = await play(page, { stopAtPreview: true, log });
      }
      console.log("j4 states:", log.join(" → "), "end:", end);
      expect(end, `j4 ended at ${end}`).toBe("preview");

      // Leave without confirming: the plan waits as a pill elsewhere.
      await page.getByRole("link", { name: "Calendar" }).first().click();
      await expect(page).toHaveURL(/\/calendar/);
      const pill = page.locator(".draft-pill-open", { hasText: "Draft plan" }).first();
      await expect(pill).toBeVisible({ timeout: 15_000 });
      await pill.click();
      const card = page.getByRole("dialog", { name: /^Draft plan: / });
      await expect(card).toBeVisible();
      await card.getByRole("button", { name: "Confirm" }).click();
      await expect(card.getByText(/Added( \d+ steps?)? to your calendar\./)).toBeVisible({ timeout: 60_000 });
      await expect.poll(async () => (await snapshot(page)).plans.some((p) => !before.plans.some((b) => b.id === p.id)), { timeout: 30_000 }).toBe(true);
      // The card's own "Close" button, not the pill's × (also named Close).
      await card.locator("button:not(.draft-pill-x)", { hasText: "Close" }).click();
      await expect(page.locator(".draft-pill-open")).toHaveCount(0);
      expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
    } finally {
      await cleanUp(page, before);
    }
  });
});

// Journey 8: Tangents → Start this. The Tangent, its "already do" move and one
// suggested idea are set up through /api/path (no AI; D27), so the journey
// starts where a student would: the Tangents page → the Tangent → Keep the
// idea → Start this → Home plans it (AI) → Confirm → a project.
test.describe("AI journey 8", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B"), actionTimeout: 30_000 });
  test.beforeEach(({ page }) => closeDailyQuestion(page));

  test("8: Tangents → Keep → Start this → a planned project", async ({ page }, info) => {
    test.setTimeout(400_000);
    const seen = watch(page);
    const before = await snapshot(page);
    const log: string[] = [];
    const title = `Get into debate ${info.project.name} ${Date.now().toString(36)}`;
    const made = await page.request.post("/api/path", { data: { action: "createPath", title, kind: "other", target: "Compete in a debate tournament", hoursPerWeek: 3, standing: "Speech class" } });
    expect(made.status()).toBe(200);
    const pathId = ((await made.json()) as { path: { id: string } }).path.id;
    try {
      const space = (await (await page.request.get(`/api/path?pathId=${pathId}`)).json()) as { nodes: { id: string; kind: string }[] };
      const work = space.nodes.find((n) => n.kind === "work")!;
      const idea = await page.request.post("/api/path", { data: { action: "addNode", parentId: work.id, title: "Watch two recorded debate rounds", detail: "Take notes on how speakers open." } });
      expect(idea.status()).toBe(200);

      await page.goto("/tangents", { waitUntil: "networkidle" });
      // The sidebar also links it (hidden on a phone): tap the one on the page.
      await page.locator(`a[href="/tangents/${pathId}"]`).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(new RegExp(`/tangents/${pathId}`));
      const row = page.locator("li.pplan-idea", { hasText: "Watch two recorded debate rounds" });
      await expect(row).toBeVisible();
      await row.getByRole("button", { name: "Keep" }).click();
      await expect(row.getByText("Kept", { exact: true })).toBeVisible();
      // Keeping opens the "when?" picker; leave it.
      await page.keyboard.press("Escape");
      await row.getByRole("button", { name: "Start this" }).click();
      await expect(page).toHaveURL(/\/($|\?)/, { timeout: 15_000 });
      const end = await play(page, { log });
      console.log("j8 states:", log.join(" → "), "end:", end);
      expect(end, `j8 ended at ${end}`).toBe("confirmed");
      await expect.poll(async () => (await snapshot(page)).plans.some((p) => !before.plans.some((b) => b.id === p.id)), { timeout: 30_000 }).toBe(true);
      expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
    } finally {
      await page.request.post("/api/path", { data: { action: "deletePath", id: pathId } });
      await cleanUp(page, before);
    }
  });
});
