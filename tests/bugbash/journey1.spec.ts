import { test, expect, hasSession, storageFor, watch } from "./helpers";

// Bug bash journey 1: age -> onboarding -> consent, as account B (fresh).
// Sign-up itself needs a new email and password (never typed): D20.
// Runs once (phone-light): finishing onboarding can't be undone for B.
test.describe("journey 1: onboarding", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "phone-light", "B can only onboard once"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("B answers, goes back, reloads mid-flow, and opens Tangent", async ({ page }) => {
    test.setTimeout(180_000);
    const seen = watch(page);
    const shot = (n: string) => page.screenshot({ path: `docs/bugbash/raw/j1-${n}.png` });
    await page.goto("/capture", { waitUntil: "networkidle" });
    const dialog = page.getByRole("dialog", { name: "Set up Tangent" });
    test.skip(!(await dialog.isVisible().catch(() => false)), "B has already onboarded");
    await expect(dialog.getByText("1 of 9")).toBeVisible();
    // Consent is stated before Continue, with a link to the details.
    await expect(dialog.getByText(/sends what you type to Anthropic's Claude/)).toBeVisible();
    await expect(dialog.getByRole("link", { name: "How we handle your data" })).toHaveAttribute("href", /privacy/);
    // Continue waits for a name.
    await expect(dialog.getByRole("button", { name: "Continue" })).toBeDisabled();
    await dialog.getByLabel("First name").fill("Bea");
    // B12: with a name but no age, Continue still waits, and the copy says so.
    await expect(dialog.getByRole("button", { name: "Continue" })).toBeDisabled();
    await expect(dialog.getByText("Only your name and age are required.")).toBeVisible();
    await dialog.getByLabel("How old are you?").selectOption("15");
    await dialog.getByRole("radio", { name: "10th" }).click();
    await shot("1-about");
    await dialog.getByRole("button", { name: "Continue" }).click();
    await expect(dialog.getByText("2 of 9")).toBeVisible();

    // Steps 2-9: answer the even ones (first choice), skip the odd ones.
    const answered: string[] = [];
    for (let n = 2; n <= 9; n++) {
      await expect(dialog.getByText(`${n} of 9`)).toBeVisible();
      // The old step animates out first (AnimatePresence "wait").
      await expect(dialog.locator(".onb-step")).toHaveCount(1);
      await page.waitForTimeout(400);
      const title = (await dialog.locator("h1").first().innerText()).trim();
      if (n === 4) {
        // Back keeps the answer; reload mid-flow keeps the step and the draft.
        await dialog.getByRole("button", { name: "Back" }).click();
        await expect(dialog.getByText("3 of 9")).toBeVisible();
        await dialog.locator(".onb-cta button").click();
        await expect(dialog.getByText("4 of 9")).toBeVisible();
        await page.reload({ waitUntil: "networkidle" });
        await expect(dialog.getByText("4 of 9")).toBeVisible();
        await expect(dialog.locator(".onb-step")).toHaveCount(1);
        await page.waitForTimeout(400);
      }
      const choices = dialog.locator("form").locator("[role=radio]:visible, [role=checkbox]:visible, [aria-pressed]:visible");
      if (n % 2 === 0 && (await choices.count()) > 0) {
        await choices.first().click();
        answered.push(title);
      }
      await shot(`${n}`);
      const cta = dialog.locator(".onb-cta button");
      if (await cta.isDisabled()) { await choices.first().click(); }
      await cta.click();
    }
    await expect(dialog.getByRole("button", { name: "Open Tangent" })).toBeVisible();
    await expect(dialog.getByText(/You're all set, Bea\./)).toBeVisible();
    await shot("ready");
    await dialog.getByRole("button", { name: "Open Tangent" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await shot("after");
    // Done stays done.
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByRole("dialog", { name: "Set up Tangent" })).toBeHidden();
    console.log("answered steps:", answered.join(" | "));
    expect([...seen.consoleErrors, ...seen.pageErrors]).toEqual([]);
    expect(seen.badResponses).toEqual([]);
  });
});
