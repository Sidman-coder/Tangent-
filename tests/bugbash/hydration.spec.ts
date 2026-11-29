import { test, expect, hasSession, storageFor, watch, type Account } from "./helpers";

// Bug bash K25: no React hydration error (#418, #422, #423, #425) on any page,
// signed in as A and B and signed out.
const SIGNED_IN = ["/", "/today", "/capture", "/calendar", "/projects", "/tasks", "/tangents", "/ai", "/settings", "/settings/context", "/settings/your-tangent", "/settings/schedule", "/settings/notifications", "/settings/privacy", "/settings/data", "/settings/account", "/settings/connectors", "/settings/security", "/settings/activity"];
const SIGNED_OUT = ["/", "/signin", "/waitlist", "/privacy", "/terms", "/parents", "/goodbye"];
const HYDRATION = /Minified React error #4(?:18|22|23|25)|hydrat/i;

for (const acct of ["A", "B", "signedOut"] as Account[]) {
  test.describe(`hydration ${acct}`, () => {
    test.skip(!hasSession(acct), `no session file for ${acct}`);
    test.use({ storageState: storageFor(acct) });
    for (const path of acct === "signedOut" ? SIGNED_OUT : SIGNED_IN) {
      test(`${acct} ${path} hydrates cleanly`, async ({ page }) => {
        const seen = watch(page);
        await page.goto(path, { waitUntil: "networkidle" });
        await page.waitForTimeout(800);
        const errors = [...seen.consoleErrors, ...seen.pageErrors].filter((e) => HYDRATION.test(e));
        expect(errors, `${path}: ${errors.join(" | ")}`).toEqual([]);
      });
    }
  });
}

// The dynamic pages: every project of A's (and a Tangent path, if any).
test.describe("hydration A dynamic", () => {
  test.skip(!hasSession("A"), "no session file for A");
  test.use({ storageState: storageFor("A") });
  test("A project and path pages hydrate cleanly", async ({ page }) => {
    await page.goto("/projects", { waitUntil: "networkidle" });
    const hrefs = await page.locator('a[href^="/projects/"]').evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
    const paths = Array.from(new Set(hrefs.filter((h) => /^\/projects\/[^/?#]+$/.test(h)))).slice(0, 8);
    await page.goto("/tangents", { waitUntil: "networkidle" });
    const pathHref = await page.locator('a[href^="/tangents/"]').first().getAttribute("href").catch(() => null);
    if (pathHref) paths.push(pathHref);
    // A arrived empty (D13); the journeys give it projects, then this runs.
    test.skip(paths.length === 0, "A has no projects yet");
    for (const path of paths) {
      const seen = watch(page);
      await page.goto(path, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      const errors = [...seen.consoleErrors, ...seen.pageErrors].filter((e) => HYDRATION.test(e));
      expect(errors, `${path}: ${errors.join(" | ")}`).toEqual([]);
      page.removeAllListeners("console");
      page.removeAllListeners("pageerror");
      page.removeAllListeners("response");
    }
  });
});
