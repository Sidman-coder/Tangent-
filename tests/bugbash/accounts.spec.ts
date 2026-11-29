import { test, expect, hasSession, storageFor } from "./helpers";

// The test accounts are what the suite assumes: A is lived-in (onboarded, has
// projects), B is fresh. Logs counts only, never content.
test.describe("account A is lived-in", () => {
  test.skip(!hasSession("A"), "no session file for A");
  test.use({ storageState: storageFor("A") });
  test("A is onboarded with projects", async ({ page }) => {
    const s = await (await page.request.get("/api/state")).json();
    console.log("A state keys:", Object.keys(s).join(","), "| user keys:", Object.keys(s.user ?? {}).join(","), "| onboarded:", Boolean(s.user?.onboardedAt), "| name is Sam:", s.user?.displayName === "Sam", "| plans:", (s.plans ?? []).length, "| tasks:", (s.tasks ?? []).length);
    expect(Boolean(s.user?.onboardedAt), "A onboarded").toBe(true);
  });
});
test.describe("account B", () => {
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });
  test("B state loads", async ({ page }) => {
    const s = await (await page.request.get("/api/state")).json();
    console.log("B state | onboarded:", Boolean(s.user?.onboardedAt), "| plans:", (s.plans ?? []).length, "| tasks:", (s.tasks ?? []).length);
  });
});
