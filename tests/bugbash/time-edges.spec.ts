import fs from "node:fs";
import { test, expect, hasSession, storageFor, watch, sidewaysScroll, type Page } from "./helpers";

// Bug bash Phase 2.6: time edges, as B at phone-light and laptop-light. The
// browser clock is set to 11:58 PM, midnight, 3 AM, Sunday night and Dec 31
// (in the student's saved timezone), and the browser itself runs in another
// timezone. Home's date line must name the student's day; crossing midnight
// with the page open moves it to the next day. Then: 200 tasks and 15
// projects seeded through the API (paced under the write limit), and very
// long names. Only the browser's clock is faked: the server keeps real time.
const RAW = "docs/bugbash/raw/time";
fs.mkdirSync(RAW, { recursive: true });
const HYDRATION = /Minified React error #(418|423|425)|hydrat/i;

/** The instant when the wall clock in `tz` reads `local` (YYYY-MM-DDTHH:MM). */
function instantIn(tz: string, local: string): Date {
  const guess = new Date(`${local}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asIf = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess.getTime() - (asIf - guess.getTime()));
}
const label = (d: Date, tz: string) => d.toLocaleDateString("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" });

async function studentTz(page: Page): Promise<string> {
  const r = await page.request.get("/api/tasks");
  return ((await r.json()) as { user: { timezone?: string } }).user.timezone || "America/New_York";
}

test.describe("time edges", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "time edges run at phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B"), timezoneId: "Asia/Tokyo", locale: "en-US" });

  const EDGES = [
    ["11:58 PM", "2026-12-01T23:58"],
    ["midnight", "2026-12-02T00:00"],
    ["3 AM", "2026-12-02T03:00"],
    ["Sunday night", "2026-12-06T23:30"],
    ["Dec 31", "2026-12-31T23:58"],
  ] as const;

  test("Home names the student's day at the edges, and rolls over at midnight", async ({ page }, info) => {
    test.setTimeout(240_000);
    const tz = await studentTz(page);
    const rows: string[] = [`student tz ${tz}, browser tz Asia/Tokyo`];
    const errs: string[] = [];
    for (const [name, local] of EDGES) {
      const at = instantIn(tz, local);
      const p = await page.context().newPage();
      const seen = watch(p);
      await p.clock.install({ time: at });
      await p.goto("/", { waitUntil: "networkidle" });
      await p.clock.runFor(2_000);
      const want = label(at, tz);
      const ok = await p.getByText(want, { exact: false }).first().isVisible().catch(() => false);
      rows.push(`${name} (${local} ${tz}) want "${want}" ${ok ? "ok" : "MISSING"}`);
      if (!ok) await p.screenshot({ path: `${RAW}/edge-${info.project.name}-${name.replace(/\W+/g, "_")}.png` });
      expect.soft(ok, `${name}: Home shows ${want}`).toBe(true);
      for (const e of [...seen.consoleErrors, ...seen.pageErrors]) errs.push(`${name}: ${e}`);
      for (const e of seen.badResponses) errs.push(`${name}: ${e}`);
      await p.close();
    }
    // Crossing midnight with the page open.
    const p = await page.context().newPage();
    const start = instantIn(tz, "2026-12-01T23:59");
    await p.clock.install({ time: start });
    await p.goto("/", { waitUntil: "networkidle" });
    await expect(p.getByText(label(start, tz)).first()).toBeVisible();
    await p.clock.runFor(120_000);
    const next = new Date(start.getTime() + 120_000);
    const rolled = await p.getByText(label(next, tz)).first().isVisible().catch(() => false);
    rows.push(`open across midnight: ${rolled ? "rolled to" : "STILL OLD, want"} "${label(next, tz)}"`);
    expect.soft(rolled, "Home rolls to the next day at midnight").toBe(true);
    await p.close();
    fs.writeFileSync(`${RAW}/edges-${info.project.name}.txt`, [...rows, "", ...errs].join("\n"));
    console.log(rows.join("\n"));
    // The server renders with the real clock, so a hydration warning from the faked
    // clock is the test's own doing; anything else counts.
    expect(errs.filter((e) => !HYDRATION.test(e))).toEqual([]);
  });
});

test.describe("heavy account and long names", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "laptop-light", "seeded once; checked at both sizes inside"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("200 tasks and 15 projects stay fast and laid out", async ({ page, browser }) => {
    test.setTimeout(900_000);
    const tag = `Seed${Date.now().toString(36)}`;
    const long = `${tag} ${"Supercalifragilistic-research-project-name ".repeat(11)}`.slice(0, 480);
    const planIds: string[] = [];
    const taskIds: string[] = [];
    // Paced at 100 writes a minute, under the 150 limit (B7).
    const pace = async () => page.waitForTimeout(600);
    try {
      for (let i = 0; i < 15; i++) {
        const r = await page.request.post("/api/plans", { data: { action: "create", title: i === 0 ? long : `${tag} project ${i + 1}` } });
        expect(r.status()).toBe(200);
        const j = (await r.json()) as { plan: { id: string; title: string } };
        if (i === 0) console.log("long project name saved as", j.plan.title.length, "chars of", long.length);
        planIds.push(j.plan.id);
        await pace();
      }
      const base = new Date();
      for (let i = 0; i < 200; i++) {
        const d = new Date(base.getTime() + (i % 21) * 86_400_000);
        const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const title = i === 0 ? long : `${tag} task ${i + 1}`;
        const r = await page.request.post("/api/tasks", { data: { action: "add_task", title, date, time: `${String(8 + (i % 12)).padStart(2, "0")}:00`, planId: planIds[i % 15], durationMin: 30 } });
        expect(r.status(), `task ${i}`).toBe(200);
        await pace();
      }
      const all = ((await (await page.request.get("/api/tasks")).json()) as { tasks: { id: string; title: string }[] }).tasks;
      for (const t of all) if (t.title.startsWith(tag)) taskIds.push(t.id);
      console.log("seeded tasks:", taskIds.length, "projects:", planIds.length);
      const longTask = all.find((t) => t.title.startsWith(tag) && t.title.length > 200);
      console.log("long task title saved as", longTask?.title.length, "chars");

      const out: string[] = [];
      for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
        const ctx = await browser.newContext({ storageState: storageFor("B"), viewport: size });
        const p = await ctx.newPage();
        const seen = watch(p);
        for (const path of ["/", "/calendar", "/tasks", "/projects", `/projects/${planIds[0]}`, `/projects/${planIds[1]}`]) {
          const t0 = Date.now();
          await p.goto(path, { waitUntil: "networkidle", timeout: 60_000 });
          const ms = Date.now() - t0;
          const side = await sidewaysScroll(p);
          out.push(`${size.width} ${path.replace(planIds[0], "<long>").replace(planIds[1], "<p2>")} ${ms}ms sideways ${side}px`);
          await p.screenshot({ path: `${RAW}/heavy-${size.width}-${path.replace(planIds[0], "long").replace(planIds[1], "p2").replace(/\W+/g, "_")}.png` });
          expect.soft(side, `${size.width} ${path} sideways`).toBeLessThanOrEqual(1);
          expect.soft(ms, `${size.width} ${path} load`).toBeLessThan(10_000);
        }
        out.push(...[...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses].map((e) => `ERR ${size.width} ${e}`));
        expect.soft([...seen.consoleErrors, ...seen.pageErrors, ...seen.badResponses]).toEqual([]);
        await ctx.close();
      }
      fs.writeFileSync(`${RAW}/heavy.txt`, out.join("\n"));
      console.log(out.join("\n"));
    } finally {
      // Clean up so B stays usable for the journeys (same pace).
      for (const id of taskIds) { await page.request.post("/api/tasks", { data: { action: "delete_task", id } }); await pace(); }
      for (const planId of planIds) { await page.request.post("/api/plans", { data: { action: "delete", planId, deleteTasks: true } }); await pace(); }
    }
  });
});

// B18: one task with a very long name, in a project with one, kept Home 500px wider than a phone.
test.describe("long project name on Today", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("Home stays on screen", async ({ page }) => {
    const tag = `Wide${Date.now().toString(36)}`;
    const long = `${tag} ${"Supercalifragilistic-research-project-name ".repeat(11)}`.slice(0, 480);
    await page.goto("/signin");
    const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
    const plan = ((await (await page.request.post("/api/plans", { data: { action: "create", title: long } })).json()) as { plan: { id: string } }).plan;
    try {
      const r = await page.request.post("/api/tasks", { data: { action: "add_task", title: long, date: today, time: "08:00", planId: plan.id, durationMin: 30 } });
      expect(r.status()).toBe(200);
      await page.goto("/", { waitUntil: "networkidle" });
      await expect(page.locator(".today-row").filter({ hasText: tag }).first()).toBeVisible();
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(1);
    } finally {
      await page.request.post("/api/plans", { data: { action: "delete", planId: plan.id, deleteTasks: true } });
    }
  });
});
