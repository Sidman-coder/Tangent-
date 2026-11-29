import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import { test, expect, hasSession, storageFor, type Account } from "./helpers";
import { SIGNED_IN, SIGNED_OUT } from "./routes";

// Bug bash Phase 2.5: axe on every route in both themes (the four projects),
// signed in as A and signed out. No serious or critical violations, every
// image has alt text, no dead same-site links, and the 404 page works.
const RAW = "docs/bugbash/raw/a11y";
fs.mkdirSync(RAW, { recursive: true });

const plan: [Account, string[]][] = [["A", [...SIGNED_IN, "/no-such-page"]], ["signedOut", SIGNED_OUT]];

for (const [acct, pages] of plan) {
  test.describe(`a11y ${acct}`, () => {
    test.skip(!hasSession(acct), `no session file for ${acct}`);
    test.use({ storageState: storageFor(acct) });
    for (const path of pages) {
      test(`${acct} ${path}`, async ({ page }, info) => {
        const res = await page.goto(path, { waitUntil: "networkidle" });
        await page.waitForTimeout(500);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
        // D32: contrast on a YouMap point faded by its depth is the map's 3D look, not text
        // to read; the same facts are full-contrast rows below. Full-opacity points still count.
        const faded = await page.evaluate((sels) => sels.filter((sel) => {
          const n = document.querySelector(sel)?.closest(".you-map-node") as HTMLElement | null;
          return !!n && Number(getComputedStyle(n).opacity) < 0.98;
        }), r.violations.filter((v) => v.id === "color-contrast").flatMap((v) => v.nodes.map((n) => n.target.join(" "))));
        for (const v of r.violations) if (v.id === "color-contrast") v.nodes = v.nodes.filter((n) => !faded.includes(n.target.join(" ")));
        r.violations = r.violations.filter((v) => v.nodes.length);
        const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 5).map((n) => n.target.join(" ")) }));
        const noAlt = await page.locator("img:not([alt])").count();
        // Same-site links on the page must answer (the 404 route is the one exception).
        const hrefs = await page.locator("a[href^='/']").evaluateAll((as) => Array.from(new Set(as.map((a) => a.getAttribute("href")!.split("#")[0]).filter(Boolean))));
        const dead: string[] = [];
        for (const h of hrefs.slice(0, 30)) {
          const resp = await page.request.get(h, { maxRedirects: 5 });
          if (resp.status() >= 400) dead.push(`${resp.status()} ${h}`);
        }
        const name = `${info.project.name}-${acct}-${path.replace(/\W+/g, "_") || "root"}`;
        fs.writeFileSync(`${RAW}/${name}.json`, JSON.stringify({ path, acct, status: res?.status(), bad, noAlt, dead, minor: r.violations.filter((v) => !bad.some((b) => b.id === v.id)).map((v) => `${v.impact} ${v.id}`) }, null, 1));
        // Signed out, the gate sends an unknown path to sign-in like any app path (D31);
        // signed in, it's the 404 page with a way back.
        if (path === "/no-such-page" && acct === "signedOut") await expect(page).toHaveURL(/\/signin\?next=%2Fno-such-page/);
        if (path === "/no-such-page" && acct !== "signedOut") {
          expect(res?.status()).toBe(404);
          await expect(page.getByRole("link").first()).toBeVisible();
        }
        expect.soft(bad).toEqual([]);
        expect.soft(noAlt).toBe(0);
        expect.soft(dead).toEqual([]);
      });
    }
  });
}
