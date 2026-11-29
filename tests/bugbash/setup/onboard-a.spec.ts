import { test, expect, hasSession, storageFor } from "../helpers";

// One-off setup (D13): A arrived not onboarded. Finish first run the way a
// student does: a made-up first name, age 16, every optional question skipped.
// Run only when /api/state says A isn't onboarded.
test.describe("setup: onboard A", () => {
  test.skip(!hasSession("A"), "no session file for A");
  test.use({ storageState: storageFor("A") });
  test("A finishes first run", async ({ page }) => {
    test.setTimeout(120_000);
    const s = await (await page.request.get("/api/state")).json();
    test.skip(Boolean(s.user?.onboardedAt), "A is already onboarded");
    await page.goto("/", { waitUntil: "networkidle" });
    await page.locator("#onb-name").fill("Sam");
    if (await page.locator("#onb-age").count()) await page.locator("#onb-age").selectOption("16");
    await page.getByRole("button", { name: "Continue" }).click();
    for (let i = 0; i < 12; i++) {
      const open = page.getByRole("button", { name: /^Open Tangent$/ });
      if (await open.count()) break;
      const skip = page.getByRole("button", { name: /^Skip$/ });
      await skip.first().waitFor({ timeout: 10_000 });
      await skip.first().click();
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: "docs/bugbash/raw/onboard-a-ready.png" });
    await page.getByRole("button", { name: "Open Tangent" }).click();
    await expect.poll(async () => Boolean((await (await page.request.get("/api/state")).json()).user?.onboardedAt), { timeout: 15_000 }).toBe(true);
  });
});
