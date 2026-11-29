import { test as base, expect, type Page, type BrowserContext } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Shared helpers for the bug-bash suite. Session files are only ever passed to
// Playwright as storageState; the suite never reads or prints them.

export const ACCOUNTS = {
  A: path.join(process.cwd(), ".auth", "student-a.json"),
  B: path.join(process.cwd(), ".auth", "student-b.json"),
} as const;
export type Account = keyof typeof ACCOUNTS | "signedOut";

export function hasSession(acct: Account): boolean {
  return acct === "signedOut" || fs.existsSync(ACCOUNTS[acct]);
}

export function storageFor(acct: Account): string | undefined {
  return acct === "signedOut" ? undefined : ACCOUNTS[acct];
}

/** Collects console errors, page errors and unexpected 4xx/5xx for one page. */
export function watch(page: Page, opts: { allowStatus?: (url: string, status: number) => boolean } = {}) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const badResponses: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text().slice(0, 300));
  });
  page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 300)));
  page.on("response", (r) => {
    const s = r.status();
    if (s >= 400 && !(opts.allowStatus?.(r.url(), s))) badResponses.push(`${s} ${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  return { consoleErrors, pageErrors, badResponses };
}

/** Sideways scroll, in px (0 is good). */
// Measured against the viewport the test set, not innerWidth: an emulated
// phone (isMobile) widens its layout viewport to fit wide content and zooms
// the page out, so innerWidth grows with the overflow and hides it (D36).
export async function sidewaysScroll(page: Page): Promise<number> {
  const set = page.viewportSize()?.width;
  return page.evaluate((w) => Math.max(0, document.documentElement.scrollWidth - (w ?? window.innerWidth)), set);
}

/** Home's once-a-day question can open on its own after load and cover the page;
 *  a student closes it with "Not now", so a journey does too, whenever it shows (D39). */
export async function closeDailyQuestion(page: Page) {
  const q = page.getByRole("dialog", { name: "One question" });
  await page.addLocatorHandler(q, async () => {
    // It can close between the check and the click (another wait saw it too).
    await q.getByRole("button", { name: "Not now" }).click({ timeout: 3_000 }).catch(() => undefined);
  });
}

export { base as test, expect };
export type { Page, BrowserContext };
