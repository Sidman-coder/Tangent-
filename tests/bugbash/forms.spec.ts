import { test, expect, hasSession, storageFor, watch, type Page } from "./helpers";

// Bug bash Phase 2.2: forms. The add-task form (Calendar → Add) as B, at
// phone-light and laptop-light: empty, 1 character, 5,000 characters, emoji
// and RTL, <script>, SQL-like text, edge dates, a time across midnight, a
// double submit (one item), and a reload (it persisted).
type Task = { id: string; title: string; date?: string; time?: string; notes?: string; completed?: boolean };

async function tasks(page: Page): Promise<Task[]> {
  const r = await page.request.get("/api/tasks");
  expect(r.status()).toBe(200);
  return ((await r.json()) as { tasks: Task[] }).tasks;
}

async function openAdd(page: Page, date: string) {
  await page.goto(`/calendar?date=${date}&add=1`, { waitUntil: "networkidle" });
  const dialog = page.getByRole("dialog").filter({ has: page.locator("#add-task-title") });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("forms: add task", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "forms run at phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  // B stays a fresh account: remove the tasks this run tagged (D40). "x" is shared
  // by every run by design (D33) and stays as one task.
  let runTag = "";
  let madeIds: string[] = [];
  test.afterEach(async ({ page }) => {
    if (!runTag) return;
    for (const t of (await tasks(page)).filter((t) => t.title.endsWith(` ${runTag}`) || madeIds.includes(t.id))) {
      await page.request.post("/api/tasks", { data: { action: "delete_task", id: t.id } });
    }
  });

  test("edge inputs save exactly, once, and survive a reload", async ({ page }, info) => {
    test.setTimeout(240_000);
    const seen = watch(page, { allowStatus: (url, s) => s === 413 && new URL(url).pathname === "/api/tasks" });
    let dialogFired = false;
    page.on("dialog", (d) => { dialogFired = true; void d.dismiss(); });
    const tag = (runTag = `bb${info.project.name.startsWith("phone") ? "p" : "l"}${Date.now().toString(36)}`);
    const add = page.getByRole("button", { name: /^Add( \d*)? tasks?$/ });

    // Empty: Add stays disabled.
    let dialog = await openAdd(page, "2026-12-02");
    await expect(add).toBeDisabled();
    await dialog.locator("#add-task-title").fill("   ");
    await expect(add).toBeDisabled();

    const cases: { title: string; date: string; time?: string; dur?: string }[] = [
      { title: "x", date: "2026-12-02" },
      { title: `🎉 مرحبا שלום ${tag}`, date: "2026-12-31", time: "23:58" },
      { title: `<script>alert(1)</script> ${tag}`, date: "2027-01-01", time: "00:00" },
      { title: `'); DROP TABLE tasks;-- ${tag}`, date: "2028-02-29", time: "03:00" },
      { title: `Across midnight ${tag}`, date: "2026-12-06", time: "23:30", dur: "90" },
    ];
    const before = await tasks(page);
    for (const c of cases) {
      dialog = await openAdd(page, c.date);
      await dialog.locator("#add-task-title").fill(c.title);
      if (c.time) await dialog.locator("#add-task-time").fill(c.time);
      if (c.dur) {
        const opts = await dialog.locator("#add-task-duration option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
        await dialog.locator("#add-task-duration").selectOption(opts.includes(c.dur) ? c.dur : opts[opts.length - 1]);
      }
      // Double submit: two fast clicks make one task.
      await add.dblclick();
      await expect(dialog).toBeHidden({ timeout: 10_000 });
    }
    await page.reload({ waitUntil: "networkidle" });
    const after = await tasks(page);
    const made = after.filter((t) => !before.some((b) => b.id === t.id));
    console.log("made:", made.map((t) => `${t.title.slice(0, 40)} @ ${t.date} ${t.time ?? ""}`).join(" | "));
    madeIds = made.map((t) => t.id);
    for (const c of cases) {
      // "x" can't carry the run tag. addTask skips an open task with the same title,
      // date and a time within 30 minutes (D33, D44); the dialog picks a free time,
      // so an older "x" at another time is a separate task (D48). The double submit
      // makes at most one new "x", and the date has an open one either way.
      if (c.title === "x") {
        expect.soft(made.filter((t) => t.title === "x").length, "double submit made one x at most").toBeLessThanOrEqual(1);
        expect.soft(after.some((t) => t.title === "x" && t.date === c.date && !t.completed), "an open x on its date").toBe(true);
        continue;
      }
      const hits = made.filter((t) => t.title === c.title);
      expect.soft(hits.length, `one task for ${c.title.slice(0, 30)}`).toBe(1);
      if (hits[0]) {
        expect.soft(hits[0].date, `date for ${c.title.slice(0, 30)}`).toBe(c.date);
        if (c.time) expect.soft(hits[0].time, `time for ${c.title.slice(0, 30)}`).toBe(c.time);
      }
    }
    // <script> shows as text, never runs.
    await page.goto("/calendar?date=2027-01-01", { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    expect(dialogFired).toBe(false);

    // 5,000 characters: refused in plain words, the form stays open, nothing saved.
    dialog = await openAdd(page, "2026-12-03");
    const long = `L${tag}` + "a".repeat(5000);
    await dialog.locator("#add-task-title").fill(long);
    await add.click();
    await expect(dialog.getByRole("alert")).toContainText(/too long/i, { timeout: 10_000 });
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: `docs/bugbash/raw/forms-long-${info.project.name}.png` });
    expect((await tasks(page)).some((t) => t.title.startsWith(`L${tag}`))).toBe(false);

    expect(seen.badResponses).toEqual([]);
    expect([...seen.consoleErrors.filter((e) => !/status of 413/.test(e)), ...seen.pageErrors]).toEqual([]);
  });
});
