import { test, expect, hasSession, storageFor } from "./helpers";

// Bug bash B20: after Done, the "How did it go?" card opens and takes focus, but
// Escape did nothing, so a keyboard student had to Tab to Skip, and the card kept
// covering Home's buttons on a phone. Escape now skips it, like Skip.
test.describe("after Done: How did it go?", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("Escape closes the card", async ({ page }) => {
    const title = `Escape check ${Date.now().toString(36)}`;
    await page.goto("/signin");
    const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
    const r = await page.request.post("/api/tasks", { data: { action: "add_task", title, date: today, time: "23:30", durationMin: 15 } });
    expect(r.status()).toBe(200);
    try {
      await page.goto("/", { waitUntil: "networkidle" });
      const notNow = page.getByRole("button", { name: "Not now" });
      if (await notNow.isVisible().catch(() => false)) await notNow.click();
      await page.getByRole("button", { name: `Done: ${title}` }).first().click();
      const card = page.getByRole("dialog", { name: "How did it go?" });
      await expect(card).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(card).toBeHidden();
    } finally {
      const all = ((await (await page.request.get("/api/tasks")).json()) as { tasks: { id: string; title: string }[] }).tasks;
      for (const t of all.filter((t) => t.title === title)) await page.request.post("/api/tasks", { data: { action: "delete_task", id: t.id } });
    }
  });
});
