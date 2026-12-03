import { test, expect, hasSession, storageFor, type Page } from "./helpers";

// Bug bash B22: on a phone, Month shows each step as a short colour bar. The bar
// was as wide as the row of bars, and that row shrank to fit its contents, so a
// day with one or two steps (no "+N more" text to give it width) showed nothing.
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function openMonth(page: Page, date: string) {
  await page.goto(`/calendar?date=${date}`, { waitUntil: "networkidle" });
  // ?date= opens that day's panel by design (D39); close it to see the month.
  if (await page.getByRole("dialog").first().isVisible().catch(() => false)) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.getByRole("tab", { name: "Month" }).click();
}

test.describe("month view", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B"), reducedMotion: "reduce" });

  test("a day with one step shows it", async ({ page }, info) => {
    const now = new Date();
    const date = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 9));
    const title = `Month bar ${info.project.name} ${Date.now().toString(36)}`;
    expect((await page.request.post("/api/tasks", { data: { action: "add_task", title, date, time: "10:00", durationMin: 30 } })).status()).toBe(200);
    const id = ((await (await page.request.get("/api/tasks")).json()) as { tasks: { id: string; title: string }[] }).tasks.find((t) => t.title === title)!.id;
    try {
      await openMonth(page, date);
      const chip = page.locator(`[data-ymd="${date}"] .cal-event[data-task-tip="${id}"]`);
      await expect(chip).toBeVisible();
      const box = (await chip.boundingBox())!;
      expect(box.width, "the step's bar has width").toBeGreaterThanOrEqual(12);
      expect(box.height).toBeGreaterThan(2);
    } finally {
      await page.request.post("/api/tasks", { data: { action: "delete_task", id } });
    }
  });

  // B23: the click that ends a drag is skipped so it doesn't also open the task.
  // But the drop moves the step to its new day first, so that click never reached
  // a step or a day, the skip stayed armed, and the student's next tap did nothing.
  test("after a drag, the next tap on a day opens it", async ({ page }, info) => {
    test.skip(info.project.name !== "laptop-light", "mouse drag; the phone's long press is journey 6");
    const now = new Date();
    const d1 = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 15));
    const d2 = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 16));
    const d3 = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 17));
    const title = `Month drag ${Date.now().toString(36)}`;
    expect((await page.request.post("/api/tasks", { data: { action: "add_task", title, date: d1, time: "10:00", durationMin: 30, commitment: "flexible" } })).status()).toBe(200);
    const id = ((await (await page.request.get("/api/tasks")).json()) as { tasks: { id: string; title: string }[] }).tasks.find((t) => t.title === title)!.id;
    const dateOf = async () => ((await (await page.request.get("/api/tasks")).json()) as { tasks: { id: string; date: string }[] }).tasks.find((t) => t.id === id)!.date;
    try {
      await openMonth(page, d1);
      const chip = page.locator(`[data-ymd="${d1}"] .cal-event[data-task-tip="${id}"]`);
      const a = (await chip.boundingBox())!;
      const b = (await page.locator(`[data-ymd="${d2}"]`).boundingBox())!;
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
      await page.mouse.up();
      await expect.poll(dateOf, { message: "dragged" }).toBe(d2);
      await page.waitForTimeout(500);
      await page.locator(`[data-ymd="${d3}"] button.cal-day`).click();
      await expect(page.locator(".calendar-day-sheet").getByRole("heading").first()).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);

      // Still: a drag that ends on its own day doesn't also open the step.
      const moved = page.locator(`[data-ymd="${d2}"] .cal-event[data-task-tip="${id}"]`);
      const c = (await moved.boundingBox())!;
      await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
      await page.mouse.down();
      await page.mouse.move(c.x + c.width / 2 + 20, c.y + c.height / 2 + 10, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(600);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await dateOf()).toBe(d2);
    } finally {
      await page.request.post("/api/tasks", { data: { action: "delete_task", id } });
    }
  });
});
