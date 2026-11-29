import fs from "node:fs";
import { test, expect, hasSession, storageFor, watch, type Page } from "./helpers";
import { SIGNED_IN } from "./routes";

// Bug bash Phase 2.4: failure modes, as B at phone-light and laptop-light.
// Every /api/* answering 500, then timing out; offline; slow 3G; notifications
// denied; back and reload mid-flow (the typed draft survives). Mic denied is
// voice.spec.ts. A page must never crash to a blank or "Application error"
// screen, never hang on a spinner, and say what happened in plain words.
const RAW = "docs/bugbash/raw/failures";
fs.mkdirSync(RAW, { recursive: true });
const CRASH = /Application error|client-side exception|Unhandled Runtime Error|Internal Server Error/i;

async function shell(page: Page): Promise<{ text: number; crash: boolean; busy: boolean }> {
  return page.evaluate((crash) => {
    const body = document.body.innerText || "";
    const busy = Array.from(document.querySelectorAll('[aria-busy="true"]')).some((e) => (e as HTMLElement).offsetParent);
    return { text: body.trim().length, crash: new RegExp(crash, "i").test(body), busy };
  }, CRASH.source);
}

test.describe("failure modes", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "failure modes run at phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  for (const mode of ["500", "timeout"] as const) {
    test(`every /api/* ${mode}`, async ({ page }, info) => {
      test.setTimeout(300_000);
      const results: Record<string, unknown> = {};
      const fails: string[] = [];
      for (const path of SIGNED_IN) {
        const seen = watch(page, { allowStatus: () => true });
        await page.route("**/api/**", (r) =>
          mode === "500"
            ? r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Something went wrong." }) })
            : r.abort("timedout"),
        );
        await page.goto(path, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(12_000);
        const s = await shell(page);
        results[path] = { ...s, pageErrors: seen.pageErrors };
        // B17: where the app state can't load, the page says so instead of a skeleton.
        if (["/calendar", "/tasks", "/projects/school"].includes(path) && !(await page.getByText("Can't reach Tangent right now.").isVisible())) fails.push(`${path}: no load-error message`);
        if (s.crash || s.text < 20 || s.busy || seen.pageErrors.length) fails.push(`${path}: ${JSON.stringify({ ...s, pageErrors: seen.pageErrors })}`);
        if (s.crash || s.text < 20) await page.screenshot({ path: `${RAW}/${mode}-${info.project.name}-${path.replace(/\W+/g, "_")}.png` });
        await page.unroute("**/api/**");
        page.removeAllListeners("console");
        page.removeAllListeners("pageerror");
        page.removeAllListeners("response");
      }
      fs.writeFileSync(`${RAW}/${mode}-${info.project.name}.json`, JSON.stringify(results, null, 1));
      expect(fails).toEqual([]);
    });
  }

  test("offline: the page stays, a save says it didn't go through", async ({ page, context }, info) => {
    const seen = watch(page, { allowStatus: () => true });
    await page.goto("/calendar?date=2026-12-04&add=1", { waitUntil: "networkidle" });
    const dialog = page.getByRole("dialog").filter({ has: page.locator("#add-task-title") });
    await dialog.locator("#add-task-title").fill("Offline try");
    await context.setOffline(true);
    await page.getByRole("button", { name: /^Add task$/ }).click();
    await expect(dialog.getByRole("alert")).toBeVisible({ timeout: 15_000 });
    const said = await dialog.getByRole("alert").innerText();
    await page.screenshot({ path: `${RAW}/offline-${info.project.name}.png` });
    await context.setOffline(false);
    console.log("offline message:", said);
    expect(said).not.toMatch(/TypeError|Failed to fetch|NetworkError|\(0\)/);
    expect(seen.pageErrors).toEqual([]);
  });

  test("slow 3G: Home and Calendar load and settle", async ({ page, context }) => {
    test.setTimeout(180_000);
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 });
    const seen = watch(page);
    for (const path of ["/", "/calendar"]) {
      const t0 = Date.now();
      await page.goto(path, { waitUntil: "load", timeout: 90_000 });
      await expect(page.locator("main").first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(3_000);
      const s = await shell(page);
      console.log(path, "slow-3G load ms", Date.now() - t0, JSON.stringify(s));
      expect(s.crash).toBe(false);
      expect(s.busy).toBe(false);
    }
    expect(seen.pageErrors).toEqual([]);
  });

  test("notifications denied: the toggle says why", async ({ page }) => {
    // The browser answers "denied", as for a student who blocked them.
    await page.addInitScript(() => {
      if (typeof Notification === "undefined") return;
      Object.defineProperty(Notification, "permission", { get: () => "denied", configurable: true });
      Notification.requestPermission = () => Promise.resolve("denied" as NotificationPermission);
    });
    const seen = watch(page);
    await page.goto("/settings/notifications", { waitUntil: "networkidle" });
    await expect(page.getByText(/Blocked in your browser/)).toBeVisible();
    expect(seen.pageErrors).toEqual([]);
    expect(seen.consoleErrors).toEqual([]);
  });

  test("back and reload mid-flow keep what was typed", async ({ page }) => {
    const seen = watch(page);
    await page.goto("/", { waitUntil: "networkidle" });
    // D34: Home's once-a-day question may open on its own; a student closes it with "Not now".
    const notNow = page.getByRole("button", { name: "Not now" });
    if (await notNow.isVisible().catch(() => false)) await notNow.click();
    const box = page.getByPlaceholder(/Type or say anything/);
    await box.click();
    await box.fill("half a thought about the bio lab");
    await page.waitForTimeout(600);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByPlaceholder(/Type or say anything/)).toHaveValue("half a thought about the bio lab");
    await page.goto("/calendar", { waitUntil: "networkidle" });
    await page.goBack({ waitUntil: "networkidle" });
    await expect(page.getByPlaceholder(/Type or say anything/)).toHaveValue("half a thought about the bio lab");
    await page.getByPlaceholder(/Type or say anything/).fill("");
    await page.waitForTimeout(600);
    expect(seen.pageErrors).toEqual([]);
  });
});
