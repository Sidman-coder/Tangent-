import { test, expect, hasSession, storageFor, watch } from "./helpers";

// Bug bash journey 9: every Settings page, as B, reached the way a student
// reaches it (from /settings, by its link). Each opens on its own heading with
// no errors. Then one real change that persists: Quiet hours on, reload, still
// on; back to how it was, reload, still that way. The destructive buttons on
// Data and Account are never pressed (the sweep and unit tests cover them).
const PAGES = [
  ["What Tangent knows", "/settings/context"],
  ["Schedule and apps", "/settings/schedule"],
  ["Notifications", "/settings/notifications"],
  ["Account", "/settings/account"],
  ["Security", "/settings/security"],
  ["AI activity", "/settings/activity"],
  ["Your data", "/settings/data"],
  ["Help and privacy", "/settings/privacy"],
] as const;

test.describe("journey 9: Settings", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("every page opens from /settings; Quiet hours persists", async ({ page }) => {
    test.setTimeout(150_000);
    const seen = watch(page);
    const reached: string[] = [];
    for (const [label, path] of PAGES) {
      await page.goto("/settings", { waitUntil: "networkidle" });
      const link = page.locator(`a[href="${path}"]:visible`).first();
      if (!(await link.count())) {
        // AI activity is only listed when it applies to the account.
        if (path === "/settings/activity") continue;
        throw new Error(`no link to ${label}`);
      }
      await link.click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      reached.push(path);
    }
    console.log("reached", reached.join(" "));
    expect(reached.length).toBeGreaterThanOrEqual(PAGES.length - 1);

    await page.goto("/settings/notifications", { waitUntil: "networkidle" });
    const quiet = page.getByRole("switch", { name: "Quiet hours" });
    await expect(quiet).toBeEnabled();
    const was = (await quiet.getAttribute("aria-checked")) === "true";
    const flip = async (to: boolean) => {
      await quiet.click();
      await expect(quiet).toHaveAttribute("aria-checked", String(to));
      await page.waitForLoadState("networkidle");
      await page.reload({ waitUntil: "networkidle" });
      await expect(quiet).toBeEnabled();
      await expect(quiet, `Quiet hours ${to ? "on" : "off"} after reload`).toHaveAttribute("aria-checked", String(to));
    };
    await flip(!was);
    await flip(was);
    expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
  });
});
