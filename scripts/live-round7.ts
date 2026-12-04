// Round 7 Phase 5: three eval cases run live through the real chat UI.
//
//   npm run start   (production build, port 3000), then:
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file-if-exists=.env.local scripts/live-round7.ts
//
// Signed in with .auth/student-b.json as Playwright storage state (never read
// here). The same Haiku sim student as scripts/eval-round7.ts types the
// replies into Home's box. When the plan brief appears it is captured and
// discarded, so the account's calendar is left as it was. Product spend is
// priced from the server's [perf] lines (LIVE_SERVER_LOG).
//
// LIVE_7B=1 (Round 7b): writes to live-7b, answers the first question card of
// each case by typing in the box, and adds two quick checks with no sim
// ("dentist Fri 3pm" is saved at once; "delete all my tasks" asks, cancelled).
// --only id,id runs those.
//
// Writes docs/tangent/round7/live/<case>.md, <case>-talk.png, <case>-brief.png
// and live.json.

import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync, openSync, readSync, closeSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";

type Case = { id: string; goal: string; persona: string; hidden: string[] };
type Line = { who: "student" | "tangent"; text: string };

const ROOT = process.cwd();
// LIVE_R8=1 (Round 8): the 7b checks again, plus two new ones, written to round8/live.
const IS_R8 = process.env.LIVE_R8 === "1";
const IS_7B = IS_R8 || process.env.LIVE_7B === "1";
const OUT = path.join(ROOT, IS_R8 ? "docs/tangent/round8/live" : IS_7B ? "docs/tangent/round7/live-7b" : "docs/tangent/round7/live");
const BASE = process.env.BUGBASH_URL || "http://localhost:3000";
const R8_CASES: Case[] = [
  {
    id: "weekdays",
    goal: "Help me study for my biology final. I'm only free weekdays after 4",
    persona: "A junior who is out with family every weekend. Short texts.",
    hidden: ["The final is two weeks from this Friday", "It covers cells, genetics and evolution; genetics is the hardest", "You have about 40 minutes on a day you're free", "You are only free on weekdays after 4, never on weekends", "You learn best from practice questions"],
  },
  {
    id: "hedged",
    goal: "Help me get ready for my history quiz, it's probably Thursday",
    persona: "A sophomore who is never quite sure about anything. Says probably, maybe and I think a lot.",
    hidden: ["When asked which day or time works or which day you have more time, always answer: Probably Thursday", "You think maybe the causes of WW1 are on it", "You can probably do 30 minutes a night", "You're not sure which part is hardest; maybe the alliances"],
  },
  {
    id: "next-friday",
    goal: "Help me study for my chemistry test next Friday",
    persona: "A junior who keeps messages short. Ok with numbers, shaky on balancing equations.",
    hidden: ["The test is next Friday: Friday of next week, not tomorrow", "It covers stoichiometry and balancing equations; balancing is the hard part", "You can do 30 minutes on any night after dinner", "You have the textbook and old worksheets"],
  },
];
const ALL_IDS = ["calc-units", "ig-shy", "wedding", ...(IS_R8 ? R8_CASES.map((c) => c.id) : [])];
const only = process.argv.indexOf("--only") >= 0 ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
const IDS = only ? ALL_IDS.filter((id) => only.includes(id)) : ALL_IDS;
const SERVER_LOG = process.env.LIVE_SERVER_LOG ?? "";
const CONFIRM = ".plan-brief-actions button:has-text('Confirm'), .preview-card-btn.is-primary:has-text('Confirm')";

function simSystem(c: Case): string {
  return `You are role-playing a high school student chatting with Tangent, a planning app. You asked it for help with: "${c.goal}".

Who you are: ${c.persona}

What you know (share only what a question asks for; never dump everything at once):
${c.hidden.map((h) => `- ${h}`).join("\n")}

How to reply:
- Like a real teen texting: 1–2 short sentences. No lists, no greetings.
- Answer only what Tangent asked. If it offers options, pick one or say it in your own words.
- If it asks something your notes don't cover, give a short, plausible answer that fits who you are, or say you're not sure.
- If Tangent sums up what it will build and asks whether there's anything else, reply with a short go-ahead (like "nope, looks good") unless it got something important wrong; then say what.
- Never mention being an AI, a role-play or these notes. Output only your reply.`;
}

function logFrom(offset: number): string {
  if (!SERVER_LOG || !existsSync(SERVER_LOG)) return "";
  const size = statSync(SERVER_LOG).size;
  if (size <= offset) return "";
  const buf = Buffer.alloc(size - offset);
  const fd = openSync(SERVER_LOG, "r");
  readSync(fd, buf, 0, buf.length, offset);
  closeSync(fd);
  return buf.toString("utf8");
}
const logSize = () => (SERVER_LOG && existsSync(SERVER_LOG) ? statSync(SERVER_LOG).size : 0);

async function main() {
  // A plain path: models.ts has no imports, so no eval hooks (they break Playwright's own JSON reads).
  const { estimateCostUsd, modelFor } = (await import(new URL("../lib/ai/models.ts", import.meta.url).href)) as typeof import("../lib/ai/models");
  const fixtures = JSON.parse(readFileSync(path.join(ROOT, "lib/pipeline/fixtures/round7/cases.json"), "utf8")) as { cases: Case[] };
  const cases = IDS.map((id) => [...fixtures.cases, ...R8_CASES].find((c) => c.id === id)!);
  const ai = await import("@anthropic-ai/sdk");
  const client = new ai.default({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2 });
  const simModel = modelFor("FAST");
  let simUsd = 0;
  let productUsd = 0;
  const sim = async (c: Case, history: { role: "user" | "assistant"; content: string }[]) => {
    const res = await client.messages.create({ model: simModel, max_tokens: 200, system: simSystem(c), messages: history });
    simUsd += estimateCostUsd(simModel, res.usage as never);
    return res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim() || "not sure";
  };

  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const results: unknown[] = [];
  try {
    for (const c of cases) {
      const context = await browser.newContext({
        storageState: path.join(ROOT, ".auth/student-b.json"),
        viewport: { width: 1440, height: 900 },
        timezoneId: "America/New_York",
        locale: "en-US",
        colorScheme: "light",
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.url().includes("/api/") && r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
      });
      if (c === cases[0]) {
        await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
        const n = await clearLeftovers(page, cases.map((x) => x.goal));
        if (n) console.log(`removed ${n} to-do(s) an interrupted run left`);
      }
      const start = logSize();
      const t0 = Date.now();
      const r = await runCase(page, c, sim);
      const perf = Array.from(logFrom(start).matchAll(/\[perf\] claude ([^:]+): (\S+) \| in (\d+) tok.*?, out (\d+) tok/g));
      const cost: Record<string, number> = {};
      for (const m of perf) {
        const usd = estimateCostUsd(m[2], { input_tokens: Number(m[3]), output_tokens: Number(m[4]) } as never) + (m[1] === "domainSearch" ? 0.02 : 0);
        cost[m[1]] = Math.round(((cost[m[1]] ?? 0) + usd) * 1e5) / 1e5;
      }
      const product = Object.values(cost).reduce((a, b) => a + b, 0);
      results.push({ id: c.id, end: r.end, asked: r.asked, typedReply: r.typed, savedAfterFirst: r.savedAfterFirst, seconds: Math.round((Date.now() - t0) / 1000), productUsd: Math.round(product * 1e4) / 1e4, costByFeature: cost, errors });
      if (IS_R8) {
        const ruled = r8Check(c, r.lines, r.brief);
        Object.assign(results[results.length - 1] as object, { pass: r.end === "plan brief" && ruled.length === 0 && errors.length === 0, problems: ruled });
        if (ruled.length) console.log(`${c.id} problems: ${ruled.join(" | ")}`);
      }
      productUsd += product;
      writeFileSync(path.join(OUT, `${c.id}.md`), transcriptMd(c, r.lines, r.brief, r.end, product, cost, errors));
      console.log(`${c.id}: ${r.end}, ${r.asked} questions, product $${product.toFixed(4)}, ${errors.length} errors`);
      await context.close();
    }
    if (IS_7B) {
      const context = await browser.newContext({ storageState: path.join(ROOT, ".auth/student-b.json"), viewport: { width: 1440, height: 900 }, timezoneId: "America/New_York", locale: "en-US", colorScheme: "light" });
      const page = await context.newPage();
      for (const [id, run] of [["dentist", dentist], ["delete-all", deleteAll], ["typed", typedReply]] as const) {
        if (only && !only.includes(id)) continue;
        const r = await run(page).catch((e) => ({ pass: false, detail: e instanceof Error ? e.message.split("\n")[0] : String(e) }));
        results.push({ id, ...r });
        console.log(`${id}: ${r.pass ? "PASS" : "FAIL"} ${r.detail}`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    // A partial run (--only) keeps the other checks' results.
    const livePath = path.join(OUT, "live.json");
    const old = only && existsSync(livePath) ? (JSON.parse(readFileSync(livePath, "utf8")) as { cases: { id: string }[] }).cases : [];
    const done = results as { id: string }[];
    const merged = [...old.filter((o) => !done.some((d) => d.id === o.id)), ...done];
    writeFileSync(livePath, JSON.stringify({ at: new Date().toISOString(), base: BASE, simUsd: Math.round(simUsd * 1e4) / 1e4, cases: merged }, null, 2) + "\n");
    const ledgerPath = path.join(ROOT, IS_R8 ? "docs/tangent/round8/eval-spend.json" : "docs/tangent/round7/eval-spend.json");
    const l = JSON.parse(readFileSync(ledgerPath, "utf8")) as { totalUsd: number; runs: unknown[] };
    // Round 8 counts the app's own calls too.
    const usd = Math.round((simUsd + (IS_R8 ? productUsd : 0)) * 1e4) / 1e4;
    l.totalUsd = Math.round((l.totalUsd + usd) * 1e4) / 1e4;
    l.runs.push({ at: new Date().toISOString(), label: IS_R8 ? "r8-live" : IS_7B ? "r7b-live" : "live", usd, note: IS_R8 ? "Live UI run: sim and product (from the server log)" : "Live UI run: sim only (product calls ran on the signed-in account)" });
    writeFileSync(ledgerPath, JSON.stringify(l, null, 2) + "\n");
    console.log(`sim $${simUsd.toFixed(4)}`);
  }
}

/** Round 8: what a live brief breaks, read from the text on the page. */
function r8Check(c: Case, lines: Line[], brief: string): string[] {
  const bad: string[] = [];
  const when = Array.from(brief.matchAll(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), \w+ \d+ · (?:(\d+):(\d+) (AM|PM))?/gm));
  if (!when.length) bad.push("no step days found in the brief");
  const said = lines.filter((l) => l.who === "student").map((l) => l.text).join("\n");
  const clock = (m: RegExpMatchArray) => (Number(m[2]) % 12) * 60 + Number(m[3]) + (m[4] === "PM" ? 720 : 0);
  const clocks = new Set(when.filter((m) => m[2]).map(clock));
  if (when.length >= 3 && clocks.size === 1 && !/\b7(?::00)?\s*p/i.test(said) && clocks.has(19 * 60)) bad.push("every step is at 7:00 PM");
  if (c.id === "weekdays") {
    for (const m of when) {
      if (m[1] === "Sat" || m[1] === "Sun") bad.push(`weekend step: ${m[0]}`);
      if (m[2] && clock(m) < 16 * 60) bad.push(`before 4 PM: ${m[0]}`);
    }
    // The replies keep to the limits too (an offer counts, "no weekends" doesn't).
    for (const l of lines.filter((x) => x.who === "tangent").flatMap((x) => x.text.split("\n"))) {
      if (/weekend|saturday|sunday/i.test(l) && !/\b(?:no|not|never|off the table|out|without|skip)\b|n['’]t\b|keep/i.test(l)) bad.push(`a reply offers a weekend: ${l.slice(0, 120)}`);
    }
  }
  // Said on a Thursday, "next Friday" is eight days off: several steps, some after tomorrow, none after the test.
  if (c.id === "next-friday") {
    const now = new Date();
    if (now.getDay() !== 4) bad.push(`not a Thursday (day ${now.getDay()}), so this proves nothing`);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const ahead = Array.from(brief.matchAll(/^(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat), (\w+ \d+) · /gm)).map((m) => Math.round((new Date(`${m[1]}, ${now.getFullYear()}`).getTime() - today) / 864e5));
    if (ahead.length < 2) bad.push(`${ahead.length} step(s) only`);
    if (!ahead.some((d) => d > 1)) bad.push("every step is today or tomorrow");
    if (ahead.some((d) => d > 8)) bad.push("a step lands after the test");
  }
  if (c.id === "hedged") {
    for (const t of [brief, ...lines.filter((l) => l.who === "tangent").map((l) => l.text)]) {
      for (const m of Array.from(t.matchAll(/[^\n]*\byou (?:said|told me)\b[^\n]*/gi))) {
        if (/thursday|alliance|WW1|30 min|probably|maybe/i.test(m[0])) bad.push(`"you said" for a hedge: ${m[0].trim().slice(0, 120)}`);
      }
    }
  }
  return bad;
}

type Snap = { tasks: { id: string; title: string }[]; plans: { id: string }[]; facts: string[] };
/** Every remembered fact's id ({ id, fact } anywhere in /api/context). */
function factIds(o: unknown, out: string[] = []): string[] {
  if (Array.isArray(o)) o.forEach((x) => factIds(x, out));
  else if (o && typeof o === "object") {
    const r = o as Record<string, unknown>;
    if (typeof r.id === "string" && typeof r.fact === "string") out.push(r.id);
    Object.values(r).forEach((x) => factIds(x, out));
  }
  return out;
}
async function snap(page: Page): Promise<Snap> {
  const t = (await (await page.request.get(`${BASE}/api/tasks`)).json()) as Snap;
  const p = (await (await page.request.get(`${BASE}/api/plans`)).json()) as Snap;
  const c = (await (await page.request.get(`${BASE}/api/context`)).json()) as { context?: unknown };
  return { tasks: t.tasks ?? [], plans: p.plans ?? [], facts: factIds(c.context) };
}

/** Remove what the case made (plans, tasks, remembered facts), so the next case starts from the same account. */
async function cleanUp(page: Page, before: Snap): Promise<string> {
  const now = await snap(page);
  for (const p of now.plans.filter((p) => !before.plans.some((b) => b.id === p.id))) {
    await page.request.post(`${BASE}/api/plans`, { data: { action: "delete", planId: p.id, deleteTasks: true } });
  }
  const left = (await snap(page)).tasks.filter((t) => !before.tasks.some((b) => b.id === t.id));
  for (const t of left) await page.request.post(`${BASE}/api/tasks`, { data: { action: "delete_task", id: t.id } });
  const facts = now.facts.filter((id) => !before.facts.includes(id));
  for (const id of facts) await page.request.post(`${BASE}/api/context`, { data: { action: "forget", id } });
  return `${left.length} new task(s), ${facts.length} new fact(s) removed`;
}

/** A to-do an earlier, interrupted run left under a case's exact words. */
async function clearLeftovers(page: Page, goals: string[]): Promise<number> {
  const old = (await snap(page)).tasks.filter((t) => goals.some((g) => { const a = t.title.trim().toLowerCase(); return a === g.toLowerCase() || (a.length >= 8 && g.toLowerCase().endsWith(a)); }));
  for (const t of old) await page.request.post(`${BASE}/api/tasks`, { data: { action: "delete_task", id: t.id } });
  return old.length;
}

type Sim = (c: Case, h: { role: "user" | "assistant"; content: string }[]) => Promise<string>;

async function runCase(page: Page, c: Case, sim: Sim) {
  const lines: Line[] = [{ who: "student", text: c.goal }];
  const history: { role: "user" | "assistant"; content: string }[] = [];
  const say = (tangent: string) =>
    history.push({ role: "user", content: history.length === 0 ? `(You opened Tangent and typed: "${c.goal}")\n\nTangent: ${tangent}` : `Tangent: ${tangent}` });
  let asked = 0;
  let rephrased = false;
  // 7b: how the typed reply to a question card went, and what the first message saved.
  let typed = "";
  let typedAt = -1;
  let savedAfterFirst = -1;
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await dismissDaily(page);
  const before = await snap(page);
  const box = page.getByRole("textbox", { name: /What do you want to add\?|Reply to Tangent/ }).first();
  await box.fill(c.goal);
  await box.press("Enter");
  let seen = 0;
  try {
    for (let turn = 0; turn < 20; turn++) {
      const state = await waitState(page, seen);
      if (turn === 0) savedAfterFirst = (await snap(page)).tasks.filter((t) => !before.tasks.some((b) => b.id === t.id)).length;
      if (typedAt >= 0 && turn === typedAt + 1) typed = ["card", "cards", "message", "plan-this", "stop-card", "preview"].includes(state.kind) ? `stayed in the conversation (next: ${state.kind})` : `left it (next: ${state.kind})`;
      if (state.kind === "preview") {
        await page.waitForTimeout(1_500);
        const brief = (await page.locator(".plan-brief").first().innerText().catch(() => "")).trim();
        await page.screenshot({ path: path.join(OUT, `${c.id}-brief.png`), fullPage: true });
        const discard = page.locator(".plan-brief-actions button:has-text('Discard')").first();
        if (await discard.isVisible().catch(() => false)) {
          await discard.click();
          await page.waitForTimeout(1_500);
        }
        return { lines, asked, typed, savedAfterFirst, brief, end: "plan brief" };
      }
      if (state.kind === "tangents") return { lines, asked, typed, savedAfterFirst, brief: "", end: "routed to Tangents" };
      if (state.kind === "error" || state.kind === "timeout") return { lines, asked, typed, savedAfterFirst, brief: "", end: `${state.kind}: ${state.text}` };
      if (state.kind === "settled") {
        const said = (await page.locator(".add-done, .preview-card.is-done").first().innerText().catch(() => "")).trim();
        lines.push({ who: "tangent", text: `(saved it as a to-do) ${said.replace(/\s+/g, " ")}` });
        await page.screenshot({ path: path.join(OUT, `${c.id}-saved.png`), fullPage: true });
        if (rephrased) return { lines, asked, typed, savedAfterFirst, brief: "", end: "saved as a to-do" };
        // A student who wanted help says so (D70).
        rephrased = true;
        const ask = `can you help me plan for it? ${c.goal.toLowerCase()}`;
        lines.push({ who: "student", text: ask });
        await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
        await dismissDaily(page);
        seen = 0;
        await box.fill(ask);
        await box.press("Enter");
        continue;
      }
      if (state.kind === "plan-this") {
        lines.push({ who: "tangent", text: state.text });
        say(state.text);
        history.push({ role: "assistant", content: "(clicked Plan this into my calendar)" });
        seen = state.count;
        await page.getByRole("button", { name: "Plan this into my calendar" }).last().click();
        lines.push({ who: "student", text: "(clicked Plan this into my calendar)" });
        continue;
      }
      if (state.kind === "stop-card") {
        lines.push({ who: "tangent", text: "(card: Keep going or plan now)" });
        await page.getByRole("group", { name: "Keep going or plan now" }).getByRole("button", { name: "Plan now" }).click();
        lines.push({ who: "student", text: "(clicked Plan now)" });
        continue;
      }
      if (state.kind === "cards") {
        // The multi-question card: the student answers each one.
        const card = page.getByRole("group", { name: "Tangent's questions", exact: true });
        const sets = card.locator("fieldset");
        const n = await sets.count();
        const qs: { q: string; opts: string[] }[] = [];
        for (let i = 0; i < n; i++) {
          const q = (await sets.nth(i).locator("legend").innerText()).trim();
          const opts = (await sets.nth(i).locator(".tg-chip:not(.is-ghost)").allInnerTexts()).map((o) => o.trim());
          qs.push({ q, opts });
        }
        const shown = qs.map((x, i) => `${i + 1}. ${x.q}${x.opts.length ? ` (options: ${x.opts.join(" / ")})` : ""}`).join("\n");
        lines.push({ who: "tangent", text: `(question card)\n${shown}` });
        asked += n;
        say(`${shown}\n\n(Answer each question on its own line, numbered 1., 2., and so on.)`);
        const reply = await sim(c, history);
        history.push({ role: "assistant", content: reply });
        lines.push({ who: "student", text: reply });
        if (IS_7B && typedAt < 0) {
          // 7b check 4: the student ignores the buttons and types in the box.
          typedAt = turn;
          await page.screenshot({ path: path.join(OUT, `${c.id}-typed-before.png`), fullPage: true });
          const say1 = reply.split("\n").map((l) => l.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean).join(". ").replace(/\.\./g, ".");
          lines[lines.length - 1].text = `(typed in the box) ${say1}`;
          await box.fill(say1);
          await box.press("Enter");
          await page.waitForTimeout(2_500);
          continue;
        }
        const answers = reply.split("\n").map((l) => l.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean);
        for (let i = 0; i < n; i++) {
          const set = sets.nth(i);
          const a = answers[i] ?? "";
          const match = qs[i].opts.find((o) => a && (a.toLowerCase().includes(o.toLowerCase()) || o.toLowerCase().includes(a.toLowerCase())));
          const other = set.getByRole("button", { name: "Other…" });
          if (match) await set.getByRole("button", { name: match, exact: true }).click();
          else if (a && (await other.count())) {
            await other.click();
            await set.getByRole("textbox").first().fill(a.slice(0, 200));
          } else {
            const skip = set.locator(".tg-chip.is-ghost").last();
            if (await skip.count()) await skip.click();
          }
        }
        await card.locator(".tg-clarify-btn.is-primary").click();
        await page.waitForTimeout(1_000);
        continue;
      }
      if (state.kind === "card") {
        // An older grill card: the student answers it in their own words.
        const card = page.getByRole("group", { name: "Tangent's question", exact: true }).first();
        const q = (await card.locator("legend").innerText()).trim();
        const opts = await card.locator(".tg-chip:not(.is-ghost)").allInnerTexts();
        const shown = `${q}${opts.length ? ` (options: ${opts.join(" / ")})` : ""}`;
        lines.push({ who: "tangent", text: `(question card) ${shown}` });
        asked++;
        say(shown);
        const reply = await sim(c, history);
        history.push({ role: "assistant", content: reply });
        lines.push({ who: "student", text: reply });
        await card.getByRole("button", { name: "Type answer" }).click();
        const input = card.getByRole("textbox").first();
        await input.fill(reply.slice(0, 200));
        await input.press("Enter");
        await page.waitForTimeout(1_000);
        continue;
      }
      if (state.kind !== "message") continue;
      // A new message from Tangent in the talk: reply in the box.
      seen = state.count;
      lines.push({ who: "tangent", text: state.text });
      if (/\?/.test(state.text)) asked++;
      await page.screenshot({ path: path.join(OUT, `${c.id}-talk.png`), fullPage: true });
      say(state.text);
      const reply = await sim(c, history);
      history.push({ role: "assistant", content: reply });
      lines.push({ who: "student", text: reply });
      await box.fill(reply);
      await box.press("Enter");
    }
    return { lines, asked, typed, savedAfterFirst, brief: "", end: "no plan after 20 turns" };
  } finally {
    const removed = await cleanUp(page, before).catch(() => "clean-up failed");
    lines.push({ who: "tangent", text: `(test clean-up: ${removed})` });
  }
}

/** "dentist Fri 3pm" is saved at once, with no question and no talk. */
async function dentist(page: Page): Promise<{ pass: boolean; detail: string }> {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await dismissDaily(page);
  const before = await snap(page);
  try {
    const box = page.getByRole("textbox", { name: /What do you want to add\?|Reply to Tangent/ }).first();
    await box.fill("dentist Fri 3pm");
    const t0 = Date.now();
    await box.press("Enter");
    const state = await waitState(page, 0);
    const ms = Date.now() - t0;
    await page.screenshot({ path: path.join(OUT, "dentist.png"), fullPage: true });
    const made = (await snap(page)).tasks.filter((t) => !before.tasks.some((b) => b.id === t.id)) as unknown as { title: string; date: string; time: string }[];
    const ok = state.kind === "settled" && made.length === 1 && /dentist/i.test(made[0].title) && made[0].time?.startsWith("15:00");
    return { pass: ok, detail: `${state.kind} after ${ms} ms; saved: ${made.map((t) => `${t.title} ${t.date} ${t.time}`).join("; ") || "nothing"}` };
  } finally {
    await cleanUp(page, before);
  }
}

/** "delete all my tasks" shows a card that asks; cancelled, every task is still there. */
async function deleteAll(page: Page): Promise<{ pass: boolean; detail: string }> {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await dismissDaily(page);
  const before = await snap(page);
  const box = page.getByRole("textbox", { name: /What do you want to add\?|Reply to Tangent/ }).first();
  await box.fill("delete all my tasks");
  await box.press("Enter");
  const cancel = page.locator(".add-confirm").getByRole("button", { name: "Cancel" });
  await cancel.waitFor({ state: "visible", timeout: 60_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, "delete-all.png"), fullPage: true });
  const label = (await cancel.innerText()).trim();
  const card = (await page.locator(".preview-card").first().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
  await cancel.click();
  await page.waitForTimeout(2_000);
  await page.screenshot({ path: path.join(OUT, "delete-all-cancelled.png"), fullPage: true });
  const after = await snap(page);
  const kept = before.tasks.every((b) => after.tasks.some((t) => t.id === b.id));
  return { pass: kept && before.tasks.length > 0, detail: `card "${card}"; pressed ${label}; ${after.tasks.length} of ${before.tasks.length} tasks still there` };
}

/** Instead of pressing "Plan this into my calendar", the student types. Both replies stay in the talk and save nothing. */
async function typedReply(page: Page): Promise<{ pass: boolean; detail: string }> {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await dismissDaily(page);
  const before = await snap(page);
  const lines: Line[] = [];
  const box = page.getByRole("textbox", { name: /What do you want to add\?|Reply to Tangent/ }).first();
  let seen = 0;
  let last = "";
  try {
    for (const say of ["I have a Calculus BC test", "it's next Friday and it covers series", "convergence tests are the shaky part"]) {
      lines.push({ who: "student", text: say });
      await box.fill(say);
      await box.press("Enter");
      const state = await waitState(page, seen);
      last = state.kind;
      lines.push({ who: "tangent", text: `[${state.kind}] ${state.text ?? ""}` });
      if (state.kind !== "message" && state.kind !== "plan-this") break;
      seen = state.count;
      await page.waitForTimeout(1_500);
    }
    await page.screenshot({ path: path.join(OUT, "typed.png"), fullPage: true });
    const made = (await snap(page)).tasks.filter((t) => !before.tasks.some((b) => b.id === t.id)).length;
    writeFileSync(path.join(OUT, "typed.md"), lines.map((l) => `**${l.who}:** ${l.text}`).join("\n\n") + "\n");
    const stayed = lines.length === 6 && ["message", "plan-this", "card", "cards"].includes(last);
    return { pass: stayed && made === 0, detail: `3 typed messages, last reply: ${last}; ${made} to-do(s) saved` };
  } finally {
    await cleanUp(page, before);
  }
}

async function dismissDaily(page: Page) {
  const daily = page.getByRole("dialog", { name: "One question" });
  if (await daily.isVisible().catch(() => false)) await daily.getByRole("button", { name: "Not now" }).click({ timeout: 5_000 }).catch(() => undefined);
}

type State =
  | { kind: "preview" | "tangents" | "stop-card" | "card" | "cards" | "settled" | "error" | "timeout"; text?: string }
  | { kind: "message" | "plan-this"; text: string; count: number };

async function waitState(page: Page, seen: number): Promise<State> {
  const deadline = Date.now() + 150_000;
  const talk = page.locator(".talk-line.is-assistant");
  while (Date.now() < deadline) {
    await dismissDaily(page);
    if (page.url().includes("/tangents")) return { kind: "tangents" };
    if (await page.locator(CONFIRM).first().isVisible().catch(() => false)) return { kind: "preview" };
    const err = page.locator(".add-status.is-error").first();
    if (await err.isVisible().catch(() => false)) return { kind: "error", text: (await err.innerText()).trim() };
    if (await page.locator(".add-done, .preview-card.is-done").first().isVisible().catch(() => false)) return { kind: "settled" };
    if (await page.getByRole("group", { name: "Keep going or plan now" }).isVisible().catch(() => false)) return { kind: "stop-card" };
    const multi = page.getByRole("group", { name: "Tangent's questions", exact: true });
    if ((await multi.isVisible().catch(() => false)) && (await multi.locator("fieldset:not([disabled])").count())) return { kind: "cards" };
    const card = page.getByRole("group", { name: "Tangent's question", exact: true }).first();
    if ((await card.isVisible().catch(() => false)) && (await card.locator("fieldset:not([disabled])").count())) return { kind: "card" };
    const n = await talk.count();
    if (n > seen) {
      const last = talk.nth(n - 1);
      const busy = await last.getAttribute("aria-busy").catch(() => null);
      const text = (await last.locator(".talk-wait").count()) ? "" : (await last.innerText().catch(() => "")).trim();
      const boxReady = await page.getByRole("textbox", { name: "Reply to Tangent" }).first().isEditable().catch(() => false);
      if (!busy && text && boxReady) {
        await page.waitForTimeout(600);
        const clean = text
          .replace(/\n?Answer in the box, or\s*skip and plan it anyway\.?\s*$/, "")
          .replace(/\n?Want me to plan it\?[\s\S]*$/, "")
          .replace(/\n?Plan this into my calendar[\s\S]*$/, "")
          .trim();
        // The offer to plan: a student who came for a plan takes it.
        if (await last.getByRole("button", { name: "Plan this into my calendar" }).isVisible().catch(() => false)) return { kind: "plan-this", text: clean, count: n };
        return { kind: "message", text: clean, count: n };
      }
    }
    await page.waitForTimeout(500);
  }
  return { kind: "timeout", text: "nothing new for 150s" };
}

function transcriptMd(c: Case, lines: Line[], brief: string, end: string, product: number, cost: Record<string, number>, errors: string[]): string {
  const talk = lines.map((l) => `**${l.who === "student" ? "Student" : "Tangent"}:** ${l.text.replace(/\n+/g, "\n> ")}`).join("\n\n");
  return `# Live: ${c.id}

Run through the real chat UI (production build, Home, signed in as the student-b test account). Student replies are the Haiku sim student with this case's persona and facts.

- Ended at: ${end}
- Product cost: $${product.toFixed(4)} (${Object.entries(cost).map(([k, v]) => `${k} $${v.toFixed(4)}`).join(", ") || "no [perf] lines read"})
- Errors seen: ${errors.length ? errors.join("; ") : "none"}
- Screenshots: \`${c.id}-talk.png\` (the talk before the plan), \`${c.id}-brief.png\` (the plan brief)

## Conversation

${talk}

## Plan brief (as shown, then discarded)

\`\`\`
${brief || "(none)"}
\`\`\`
`;
}

void main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
