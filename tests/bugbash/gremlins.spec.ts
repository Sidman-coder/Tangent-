import fs from "node:fs";
import path from "node:path";
import { test, expect, hasSession, storageFor, watch } from "./helpers";

// Bug bash Phase 2.3: gremlins, account B, fixed seed, 60 s on each of Home
// (Today now lives on Home: /today redirects there, B10), Capture, Calendar,
// a project and Settings. Safety: the routes behind delete-account, delete-all,
// forget-everything, Redo setup, sign-out and clearing AI activity are blocked at the
// network, so a random click can never reach them; AI routes are stubbed (no
// spend); the horde stays on its page. Counts page errors, uncaught console
// errors, 5xx and a blank or crashed screen.
export const SEED = 20261128;
const RAW = "docs/bugbash/raw/gremlins";
fs.mkdirSync(RAW, { recursive: true });
const BLOCK = /\/(api\/account\/delete|api\/reset|auth\/signout|api\/ai-activity)(\/|$|\?)/;
const AI = /\/api\/(chat|voice|voice-browser|voice-token|grill|path-intake|daily-brief|short-titles|brief-sources\/find|rounds\/review|proactive)(\/|$|\?)/;
const GREMLINS = fs.readFileSync(path.join(process.cwd(), "node_modules/gremlins.js/dist/gremlins.min.js"), "utf8");

test.describe("gremlins", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "phone-light", "gremlins run once, at phone size"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  for (const target of ["/", "/capture", "/calendar", "/projects/:first", "/settings"]) {
    test(`60 s on ${target}`, async ({ page }) => {
      test.setTimeout(150_000);
      let where = target;
      let tempPlan: string | null = null;
      if (target === "/projects/:first") {
        const plans = ((await (await page.request.get("/api/tasks")).json()) as { plans: { id: string }[] }).plans;
        if (plans.length) where = `/projects/${plans[0].id}`;
        else {
          // B has no project (other specs clean theirs up): make one for the horde, removed after.
          const made = ((await (await page.request.post("/api/plans", { data: { action: "create", title: "Gremlin test project" } })).json()) as { plan: { id: string } }).plan;
          tempPlan = made.id;
          where = `/projects/${made.id}`;
        }
      }
      try {
      const blocked: string[] = [];
      await page.route(BLOCK, (r) => { blocked.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`); return r.abort(); });
      // Redo setup (DELETE /api/onboarding) would put B back in first-run setup.
      await page.route(/\/api\/onboarding(\?|$)/, (r) => {
        if (r.request().method() !== "DELETE") return r.continue();
        blocked.push("DELETE /api/onboarding");
        return r.abort();
      });
      // "Forget everything" (POST /api/context forget_all) is never pressed, even by a gremlin.
      await page.route(/\/api\/context(\?|$)/, (r) => {
        if (r.request().method() !== "POST" || !/forget_all/.test(r.request().postData() ?? "")) return r.continue();
        blocked.push("POST /api/context forget_all");
        return r.abort();
      });
      await page.route(AI, (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: "AI stubbed by the bug-bash gremlins." }) }));
      const seen = watch(page, { allowStatus: (u, s) => s < 500 || (AI.test(u) && s === 503) });
      page.on("dialog", (d) => void d.dismiss());
      // Stay on the page: a navigation away is noted and undone.
      const left: string[] = [];
      page.on("framenavigated", (f) => { if (f === page.mainFrame()) { const p = new URL(f.url()).pathname; if (p !== where) left.push(p); } });
      await page.goto(where, { waitUntil: "networkidle" });
      await page.addScriptTag({ content: GREMLINS });
      await page.evaluate(({ seed }) => {
        const g = (window as unknown as { gremlins: any }).gremlins;
        const horde = g.createHorde({
          randomizer: new g.Chance(seed),
          species: [g.species.clicker(), g.species.toucher(), g.species.formFiller(), g.species.scroller(), g.species.typer()],
          mogwais: [g.mogwais.alert(), g.mogwais.gizmo({ maxErrors: 1000 })],
          strategies: [g.strategies.distribution({ delay: 50, nb: 1000 })],
        });
        (window as unknown as { __horde: Promise<unknown> }).__horde = horde.unleash().catch(() => undefined);
      }, { seed: SEED });
      // Run 60 s; if the horde navigated away, come back and keep going.
      const end = Date.now() + 60_000;
      while (Date.now() < end) {
        await page.waitForTimeout(5_000);
        if (new URL(page.url()).pathname !== where) {
          await page.goto(where, { waitUntil: "networkidle" });
          await page.addScriptTag({ content: GREMLINS });
          await page.evaluate(({ seed }) => {
            const g = (window as unknown as { gremlins: any }).gremlins;
            void g.createHorde({ randomizer: new g.Chance(seed), species: [g.species.clicker(), g.species.toucher(), g.species.formFiller(), g.species.scroller(), g.species.typer()], mogwais: [g.mogwais.alert()], strategies: [g.strategies.distribution({ delay: 50, nb: 1000 })] }).unleash().catch(() => undefined);
          }, { seed: SEED });
        }
      }
      await page.evaluate(() => { (window as unknown as { gremlins?: { stop?: () => void } }).gremlins?.stop?.(); }).catch(() => {});
      // After the storm the app still renders and answers.
      await page.goto(where, { waitUntil: "networkidle" });
      const body = await page.locator("body").innerText();
      const crashed = /Application error|client-side exception/i.test(body) || body.trim().length < 20;
      await page.screenshot({ path: `${RAW}${where.replace(/\W+/g, "_") || "_root"}.png` });
      const name = target.replace(/\W+/g, "_") || "root";
      const report = { seed: SEED, where, pageErrors: seen.pageErrors, consoleErrors: seen.consoleErrors.filter((e) => !/status of 503/.test(e)), bad: seen.badResponses, blocked, leftTo: Array.from(new Set(left)), crashed };
      fs.writeFileSync(`${RAW}/${name}.json`, JSON.stringify(report, null, 1));
      console.log(target, JSON.stringify({ ...report, consoleErrors: report.consoleErrors.length, pageErrors: report.pageErrors.length }));
      expect(crashed).toBe(false);
      expect(seen.pageErrors).toEqual([]);
      expect(report.bad).toEqual([]);
      } finally {
        if (tempPlan) await page.request.post("/api/plans", { data: { action: "delete", planId: tempPlan, deleteTasks: true } });
      }
    });
  }
});
