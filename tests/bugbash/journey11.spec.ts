import { test, expect, watch } from "./helpers";

// Bug bash journey 11: someone without an invite. Signed out: the landing page's
// "Request an invite" → Create account → "Email me a code" → "Check your email".
// The signup POST is answered in the browser the way /auth/signup answers
// (D25): a real one emails a code to an inbox the bash can't read, and the next
// step needs a password, which the run rules forbid typing. Then /waitlist,
// signed out, which goes to sign-in (D39). What a signed-in uninvited account sees (every page
// goes to /waitlist, every API answers 403) is unit-tested in lib/auth-gate.test.ts.
test.describe("journey 11: uninvited → waitlist", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.use({ storageState: { cookies: [], origins: [] } });

  test("Request an invite → code step; the waitlist page", async ({ page }) => {
    const seen = watch(page);
    const sent: string[] = [];
    await page.route(/\/auth\/signup(\?|$)/, async (r) => {
      sent.push(r.request().postData() ?? "");
      await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Request an invite" }).first().click();
    await expect(page).toHaveURL(/\/signin\?mode=create/);
    await expect(page.getByRole("tab", { name: "Create account" })).toHaveAttribute("aria-selected", "true");
    const send = page.getByRole("button", { name: "Email me a code" });
    await expect(send).toBeDisabled();
    await page.getByLabel("School or personal email").fill("bugbash-uninvited@example.com");
    await send.click();
    await expect(page.getByText("Check your email")).toBeVisible();
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]).email).toBe("bugbash-uninvited@example.com");

    // The waitlist page is for a signed-in account that isn't in yet; signed out it
    // goes to sign-in by design (lib/auth/gate.ts, lib/auth-gate.test.ts; D39).
    await page.goto("/waitlist", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.getByLabel("School or personal email")).toBeVisible();
    expect([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
  });
});
