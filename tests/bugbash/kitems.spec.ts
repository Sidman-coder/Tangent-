import { test, expect, hasSession, storageFor, watch, closeDailyQuestion, type Page } from "./helpers";

// Playwright won't let a spec import another spec, so these are small copies of
// journeys-ai.spec.ts's helpers.
type Plan = { id: string };
async function snapshot(page: Page): Promise<{ tasks: { id: string }[]; plans: Plan[] }> {
  const t = (await (await page.request.get("/api/tasks")).json()) as { tasks: { id: string }[] };
  const p = (await (await page.request.get("/api/plans")).json()) as { plans: Plan[] };
  return { tasks: t.tasks, plans: p.plans };
}
async function cleanUp(page: Page, before: { tasks: { id: string }[]; plans: Plan[] }) {
  const now = await snapshot(page);
  for (const p of now.plans.filter((p) => !before.plans.some((b) => b.id === p.id))) {
    await page.request.post("/api/plans", { data: { action: "delete", planId: p.id, deleteTasks: true } });
  }
  for (const t of (await snapshot(page)).tasks.filter((t) => !before.tasks.some((b) => b.id === t.id))) {
    await page.request.post("/api/tasks", { data: { action: "delete_task", id: t.id } });
  }
}
/** Wait until Home settles: a saved receipt, a preview, a question, or a reply. */
async function play(page: Page, opts: { log: string[]; stopAtPreview?: boolean }): Promise<string> {
  const states: [string, ReturnType<Page["locator"]>][] = [
    ["preview", page.locator(".preview-card-btn.is-primary:has-text('Confirm'), .plan-brief-actions button:has-text('Confirm')").first()],
    ["asking", page.getByRole("group", { name: /Tangent's question|Tangent's questions|Keep going or plan now/ }).first()],
    ["plan-this", page.getByRole("button", { name: "Plan this into my calendar" }).last()],
    ["settled", page.locator(".add-done, .preview-card.is-done, .add-status.is-error").first()],
  ];
  const daily = page.getByRole("dialog", { name: "One question" });
  const deadline = Date.now() + 90_000;
  await page.waitForTimeout(1_000);
  while (Date.now() < deadline) {
    if (await daily.isVisible().catch(() => false)) {
      await daily.getByRole("button", { name: "Not now" }).click({ timeout: 5_000 }).catch(() => undefined);
      continue;
    }
    // Round 7: discovery asks in the talk; a student in a hurry skips to the plan.
    const skip = page.getByRole("button", { name: "skip and plan it anyway" }).last();
    if (await skip.isVisible().catch(() => false)) {
      opts.log.push("discovery");
      await skip.click();
      await page.waitForTimeout(1_000);
      continue;
    }
    for (const [name, loc] of states) {
      if (await loc.isVisible().catch(() => false)) { opts.log.push(name); return name; }
    }
    await page.waitForTimeout(500);
  }
  opts.log.push("timeout");
  return "timeout";
}

// Bug bash Phase 3: the known bugs re-checked signed in, on the final build, as B
// through Home's box (real AI calls, counted in docs/bugbash/AI-SPEND.md). The
// Canvas items (K1 tidy, K2, K3, K9, K10 import, K13 course tags) need a
// Canvas-connected account, which the test accounts aren't; their proof is the
// unit tests (D45). Everything a test makes is removed.
type Task = { id: string; title: string; date: string; notes?: string | null };

async function send(page: Page, words: string, log: string[]) {
  await page.goto("/", { waitUntil: "networkidle" });
  const box = page.getByRole("textbox", { name: /What do you want to add\?|Reply to Tangent/ }).first();
  await box.fill(words);
  await box.press("Enter");
  return play(page, { log, stopAtPreview: true });
}

async function made(page: Page, before: { tasks: { id: string }[] }): Promise<Task[]> {
  const r = (await (await page.request.get("/api/tasks")).json()) as { tasks: Task[] };
  return r.tasks.filter((t) => !before.tasks.some((b) => b.id === t.id));
}

/** The coming Friday in the browser's own time zone, "YYYY-MM-DD". */
function friday(page: Page): Promise<string> {
  return page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7));
    return d.toLocaleDateString("en-CA");
  });
}

test.describe("K-items signed in", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "laptop-light", "laptop-light only (AI spend)"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B"), actionTimeout: 30_000 });
  test.beforeEach(({ page }) => closeDailyQuestion(page));

  test("K1: 'essay due friday' is due Friday", async ({ page }) => {
    test.setTimeout(240_000);
    const seen = watch(page);
    const before = await snapshot(page);
    const log: string[] = [];
    try {
      const fri = await friday(page);
      const end = await send(page, "english essay due friday", log);
      let essay: Task | undefined;
      await expect.poll(async () => (essay = (await made(page, before)).find((t) => /essay/i.test(t.title))), { timeout: 30_000 }).toBeTruthy();
      console.log(`K1 states: ${log.join(" → ")} end: ${end}; saved on ${essay!.date}; notes: ${(essay!.notes ?? "").replace(/\s+/g, " ").slice(0, 120)}`);
      expect(essay!.date <= fri, `saved on ${essay!.date}, due ${fri}`).toBe(true);
      const due = /DUE:\s*(\d{4}-\d{2}-\d{2})/.exec(essay!.notes ?? "")?.[1];
      if (due) expect(due).toBe(fri);
      await page.screenshot({ path: "docs/bugbash/raw/kitems/k1.png" });
      expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
    } finally {
      await cleanUp(page, before);
    }
  });

  test("K7: 'study for … on friday' is placed before Friday", async ({ page }) => {
    test.setTimeout(240_000);
    const before = await snapshot(page);
    const log: string[] = [];
    try {
      const fri = await friday(page);
      const end = await send(page, "study for my history test on friday", log);
      if (end === "preview") await page.locator(".preview-card-btn.is-primary:has-text('Confirm'), .plan-brief-actions button:has-text('Confirm')").first().click();
      let study: Task[] = [];
      await expect.poll(async () => (study = (await made(page, before)).filter((t) => /stud|history/i.test(t.title))).length, { timeout: 60_000 }).toBeGreaterThan(0);
      console.log(`K7 states: ${log.join(" → ")} end: ${end}; dates: ${study.map((t) => t.date).join(", ")}; test day ${fri}`);
      for (const t of study) expect(t.date < fri, `"${t.title}" on ${t.date}, test ${fri}`).toBe(true);
      await page.screenshot({ path: "docs/bugbash/raw/kitems/k7.png" });
    } finally {
      await cleanUp(page, before);
    }
  });

  test("K8: a weekly commitment only offers busy time", async ({ page }) => {
    test.setTimeout(240_000);
    const before = await snapshot(page);
    const log: string[] = [];
    try {
      await send(page, "soccer every wednesday 5-7", log);
      await expect(page.getByText(/busy time/i).last()).toBeVisible({ timeout: 60_000 });
      await page.screenshot({ path: "docs/bugbash/raw/kitems/k8.png" });
      const after = await snapshot(page);
      console.log(`K8 states: ${log.join(" → ")}; new plans ${after.plans.length - before.plans.length}, new tasks ${after.tasks.length - before.tasks.length}`);
      expect(after.plans.length).toBe(before.plans.length);
      expect(log).not.toContain("preview");
    } finally {
      await cleanUp(page, before);
    }
  });

  test("K14: an appointment is saved with no question", async ({ page }) => {
    test.setTimeout(240_000);
    const before = await snapshot(page);
    const log: string[] = [];
    try {
      await send(page, "dentist appointment tuesday at 4pm", log);
      await expect.poll(async () => (await made(page, before)).filter((t) => /dentist/i.test(t.title)).length, { timeout: 30_000 }).toBeGreaterThan(0);
      console.log(`K14 states: ${log.join(" → ")}`);
      expect(log).not.toContain("asking");
      await page.screenshot({ path: "docs/bugbash/raw/kitems/k14.png" });
    } finally {
      await cleanUp(page, before);
    }
  });

  test("K16: a sentence about the work is answered, not saved", async ({ page }) => {
    test.setTimeout(240_000);
    const before = await snapshot(page);
    const log: string[] = [];
    try {
      await send(page, "I think we should focus on getting this done", log);
      await page.waitForTimeout(8_000);
      const extra = await made(page, before);
      console.log(`K16 states: ${log.join(" → ")}; new tasks ${extra.length}`);
      expect(extra.map((t) => t.title)).toEqual([]);
      await page.screenshot({ path: "docs/bugbash/raw/kitems/k16.png" });
    } finally {
      await cleanUp(page, before);
    }
  });
});
