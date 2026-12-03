import { test, expect, hasSession, storageFor, watch, type Page } from "./helpers";

// Bug bash journey 6: Calendar, as B. A flexible step on the 8th of next month:
//  - drag it to the 10th in the month grid (mouse on a laptop; long press and
//    move with a finger on a phone, through CDP touch events) → it moves, and
//    the Undo toast puts it back;
//  - the day panel: Done and Not done, then "Move to" another day;
//  - the rail (wide screens only): a suggested question gets an answer (one AI call).
// Checked through the API; the step is deleted afterwards.
type Task = { id: string; title: string; date: string; time: string | null; completed?: boolean };

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function find(page: Page, id: string): Promise<Task> {
  const all = ((await (await page.request.get("/api/tasks")).json()) as { tasks: Task[] }).tasks;
  return all.find((t) => t.id === id)!;
}

/** Long press then move with one finger, the way a phone drags (CDP touch events). */
async function touchDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  const pt = (p: { x: number; y: number }) => [{ x: p.x, y: p.y, id: 1, radiusX: 2, radiusY: 2, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(from) });
  await page.waitForTimeout(600);
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt({ x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 }) });
    await page.waitForTimeout(30);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test.describe("journey 6: Calendar", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B"), actionTimeout: 30_000 });

  test("drag, day panel, rail", async ({ page }, info) => {
    test.setTimeout(180_000);
    const phone = info.project.name.startsWith("phone");
    const seen = watch(page);
    const now = new Date();
    const d1 = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 8));
    const d2 = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 10));
    const d3 = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 12));
    const title = `J6 practice ${info.project.name} ${Date.now().toString(36)}`;
    const add = await page.request.post("/api/tasks", { data: { action: "add_task", title, date: d1, time: "10:00", durationMin: 30, commitment: "flexible" } });
    expect(add.status()).toBe(200);
    const all = ((await (await page.request.get("/api/tasks")).json()) as { tasks: Task[] }).tasks;
    const id = all.find((t) => t.title === title)!.id;
    try {
      await page.goto(`/calendar?date=${d1}`, { waitUntil: "networkidle" });
      // D39: ?date= opens that day's panel by design; close it to reach the views.
      const dayPanel = page.getByRole("dialog");
      if (await dayPanel.first().isVisible().catch(() => false)) {
        await page.keyboard.press("Escape");
        await expect(dayPanel).toHaveCount(0);
      }
      await page.getByRole("tab", { name: "Month" }).click();
      // Month cells shorten long titles ("J6 practice l…"), so find the chip by its task id.
      const chip = page.locator(`[data-ymd="${d1}"] .cal-event[data-task-tip="${id}"]`);
      await expect(chip).toBeVisible();

      // Drag to d2.
      const a = (await chip.boundingBox())!;
      const b = (await page.locator(`[data-ymd="${d2}"]`).boundingBox())!;
      const from = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
      const to = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      if (phone) await touchDrag(page, from, to);
      else {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 12 });
        await page.mouse.up();
      }
      await expect.poll(async () => (await find(page, id)).date, { message: "dragged to d2" }).toBe(d2);
      expect((await find(page, id)).time?.slice(0, 5)).toBe("10:00");
      await page.getByRole("button", { name: "Undo" }).first().click();
      await expect.poll(async () => (await find(page, id)).date, { message: "Undo puts it back" }).toBe(d1);

      // Day panel: Done / Not done, then Move to d3.
      await page.locator(`[data-ymd="${d1}"] button.cal-day`).click();
      const panel = page.locator(".calendar-day-sheet");
      await expect(panel.getByRole("heading", { level: 3 })).toBeVisible();
      await panel.getByRole("button", { name: `Done: ${title}` }).click();
      await expect.poll(async () => (await find(page, id)).completed).toBe(true);
      await panel.getByRole("button", { name: `Done: ${title}`, pressed: true }).click();
      await expect.poll(async () => (await find(page, id)).completed ?? false).toBe(false);
      await panel.getByLabel(`Move ${title} to`).fill(d3);
      await panel.getByRole("button", { name: "Move", exact: true }).click();
      await expect.poll(async () => (await find(page, id)).date, { message: "Move to d3" }).toBe(d3);
      await page.keyboard.press("Escape");
      await expect(panel.getByRole("heading", { level: 3 })).toBeHidden();

      // Rail: wide screens only.
      if (!phone) {
        const rail = page.locator("aside.cal-rail");
        await expect(rail.getByRole("heading", { name: "Your next 7 days" })).toBeVisible();
        await rail.getByRole("button", { name: "Is this week too much?" }).click();
        await expect(rail.locator(".inline-ask-line.is-assistant").first()).toBeVisible({ timeout: 60_000 });
        const reply = (await rail.locator(".inline-ask-line.is-assistant").first().innerText()).trim();
        console.log("rail reply:", reply.slice(0, 200));
        expect(reply.length).toBeGreaterThan(10);
      }
      expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
    } finally {
      await page.request.post("/api/tasks", { data: { action: "delete_task", id } });
    }
  });
});
