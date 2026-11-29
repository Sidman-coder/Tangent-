import { test, expect, hasSession, storageFor, type Account } from "./helpers";

// Phase 0.6: both prepared sessions load signed in.
for (const acct of ["A", "B"] as Account[]) {
  test.describe(`session ${acct}`, () => {
    test.skip(!hasSession(acct), `no session file for ${acct}`);
    test.use({ storageState: storageFor(acct) });
    test(`account ${acct} is signed in and allowed`, async ({ page }) => {
      const res = await page.request.get("/api/state");
      expect(res.status(), "GET /api/state").toBe(200);
      await page.goto("/");
      await expect(page).not.toHaveURL(/\/(signin|waitlist|not-yet|welcome)/);
    });
  });
}
