import { test, expect, hasSession, storageFor, watch, closeDailyQuestion, type Page } from "./helpers";

// Bug bash journey 5: Today on Home, as B. A flexible step planned for today:
// Done → receipt → Undo; Not today → it moves → Undo puts it back; Too big →
// the split preview (one small AI call) → Keep as is. Checked through the API
// after each step. The step is deleted afterwards.
type Task = { id: string; title: string; date: string; time: string | null; completed?: boolean };

const todayIn = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

async function tasks(page: Page): Promise<{ tasks: Task[]; user: { timezone?: string } }> {
  return (await page.request.get("/api/tasks")).json();
}

test.describe("journey 5: Today", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B"), actionTimeout: 30_000 });

  test("Done / Undo / Not today / Undo / Too big", async ({ page }, info) => {
    test.setTimeout(180_000);
    const seen = watch(page);
    await closeDailyQuestion(page);
    const first = await tasks(page);
    const tz = first.user.timezone || "America/New_York";
    const today = todayIn(tz);
    // No time of day, so it can't read as missed this late in the evening.
    const title = `J5 read chapter ${info.project.name} ${Date.now().toString(36)}`;
    const add = await page.request.post("/api/tasks", { data: { action: "add_task", title, date: today, durationMin: 30, commitment: "flexible" } });
    expect(add.status()).toBe(200);
    const id = (await tasks(page)).tasks.find((t) => t.title === title)!.id;
    const get = async () => (await tasks(page)).tasks.find((t) => t.id === id)!;
    try {
      await page.goto("/", { waitUntil: "networkidle" });
      const row = page.locator("article.today-row", { has: page.getByRole("button", { name: `Done: ${title}` }) });
      await expect(row).toBeVisible();

      // Done → receipt with Undo → back to not done.
      await row.getByRole("button", { name: `Done: ${title}` }).click();
      await expect(page.getByText(`Completed “${title}”`)).toBeVisible();
      await expect.poll(async () => (await get()).completed).toBe(true);
      // Skip the after-Done check-in if it appears, then Undo.
      await page.getByRole("button", { name: "Undo" }).click();
      await expect.poll(async () => (await get()).completed ?? false).toBe(false);
      const skip = page.getByRole("button", { name: /^Skip$/ });
      if (await skip.isVisible().catch(() => false)) await skip.click();

      // Not today → moved to a later day → Undo puts it back on today.
      const openActions = async () => {
        const more = row.getByRole("button", { name: `More for ${title}` });
        if (await more.isVisible().catch(() => false)) await more.click();
        else await row.hover();
      };
      await openActions();
      await row.getByRole("button", { name: "Not today" }).click();
      await expect(page.getByText(new RegExp(`Moved “${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}” to`))).toBeVisible();
      await expect.poll(async () => (await get()).date > today).toBe(true);
      await page.getByRole("button", { name: "Undo" }).click();
      await expect.poll(async () => (await get()).date).toBe(today);

      // Too big → the split preview (or its friendly failure) → Keep as is; nothing changes.
      await page.reload({ waitUntil: "networkidle" });
      await expect(row).toBeVisible();
      await openActions();
      await row.getByRole("button", { name: "Too big" }).click();
      await expect(row.getByRole("button", { name: /Use these|Try again/ })).toBeVisible({ timeout: 45_000 });
      await row.getByRole("button", { name: "Keep as is" }).click();
      await expect(row.getByRole("button", { name: "Keep as is" })).toBeHidden();
      const after = await get();
      expect(after.date).toBe(today);
      expect(after.completed ?? false).toBe(false);
      expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
    } finally {
      await page.request.post("/api/tasks", { data: { action: "delete_task", id } });
    }
  });
});
