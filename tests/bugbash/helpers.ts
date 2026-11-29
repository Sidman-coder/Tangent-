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
export async function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
}

export { base as test, expect };
export type { Page, BrowserContext };
