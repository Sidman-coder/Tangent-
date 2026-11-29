import { test, expect, hasSession, storageFor, watch } from "./helpers";

// Bug bash journey 10: sign out → sign in, as B (D22). A real sign-out would
// revoke the session that .auth/student-b.json holds, and signing back in needs
// a password the run rules forbid typing. So the Settings → Account "Sign out"
// button is pressed for real, and its POST is answered in the browser the way
// /auth/signout answers: the auth cookies dropped, 303 to /signin. Checked:
// the button posts to /auth/signout, Tangent's local keys are cleared (the theme
// is kept), the sign-in page renders, and app pages and APIs are closed to the
// signed-out browser. A real sign-out and sign-in is one of Sid's phone checks.
test.describe("journey 10: sign out → sign in", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("Sign out lands on sign-in, clears Tangent keys, closes the app", async ({ page }) => {
    const seen = watch(page, { allowStatus: (u, s) => s === 401 && /\/api\/tasks/.test(u) });
    const posts: string[] = [];
    await page.route(/\/auth\/signout(\?|$)/, async (r) => {
      posts.push(`${r.request().method()} ${r.request().postData() ?? ""}`);
      await page.context().clearCookies();
      await r.fulfill({ status: 303, headers: { location: "/signin", "cache-control": "no-store" } });
    });
    await page.goto("/settings/account", { waitUntil: "networkidle" });
    await page.evaluate(() => {
      localStorage.setItem("tangent:bugbash-probe", "1");
      localStorage.setItem("tangent-theme", "light");
    });
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/signin/);
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatch(/^POST/);
    expect(posts[0]).not.toMatch(/scope=global/);
    await expect(page.getByLabel("School or personal email")).toBeVisible();
    const keys = await page.evaluate(() => ({ probe: localStorage.getItem("tangent:bugbash-probe"), theme: localStorage.getItem("tangent-theme") }));
    expect(keys).toEqual({ probe: null, theme: "light" });

    // Signed out now: app pages go to sign-in (keeping where you were going), APIs say 401.
    await page.goto("/calendar", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/signin\?next=%2Fcalendar|\/signin\?next=\/calendar/);
    const api = await page.request.get("/api/tasks");
    expect(api.status()).toBe(401);
    expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
  });
});
