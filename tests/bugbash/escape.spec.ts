import { test, expect, hasSession, storageFor } from "./helpers";

// Bug bash B11: every modal closes with Escape. Opens each one B can open
// without AI or side effects, presses Escape, and expects it gone.
test.describe("Escape closes modals", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  const CASES: { page: string; open: RegExp; dialog: string }[] = [
    { page: "/projects", open: /^New Tangent$/, dialog: "Start a Tangent" },
    { page: "/tangents", open: /Start your first Tangent|New Tangent/, dialog: "Start a Tangent" },
  ];
  for (const c of CASES) {
    test(`${c.page}: "${c.dialog}"`, async ({ page }) => {
      await page.goto(c.page, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: c.open }).first().click();
      const dialog = page.getByRole("dialog", { name: c.dialog });
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden({ timeout: 3_000 });
    });
  }
  test("/calendar: add task", async ({ page }) => {
    await page.goto("/calendar?date=2026-12-02&add=1", { waitUntil: "networkidle" });
    await expect(page.locator("#add-task-title")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#add-task-title")).toBeHidden({ timeout: 3_000 });
  });
});
