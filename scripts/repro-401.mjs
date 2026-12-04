// Round 8 Step 4: tries to reproduce the one 401 a signed-in GET /api/tasks got
// (B46 in docs/tangent/ROUND7B-DECISIONS.md). Reads only; saves nothing.
//   production build on port 3000, then: node scripts/repro-401.mjs
// Each round starts from the saved session (an old access token forces a token
// refresh), opens pages fast, and asks for the tasks many times at once.

import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = process.env.BUGBASH_URL || "http://localhost:3000";
const ROUNDS = Number(process.env.ROUNDS || 6);
const all = [];
const browser = await chromium.launch();
try {
  for (let r = 0; r < ROUNDS; r++) {
    const context = await browser.newContext({ storageState: path.join(process.cwd(), ".auth/student-b.json") });
    const note = (how) => (res) => {
      const u = new URL(res.url());
      if (u.pathname !== "/api/tasks" || res.request().method() !== "GET") return;
      const t = res.request().timing();
      all.push({ round: r, how, status: res.status(), ms: Math.round(t.responseStart - t.requestStart) });
    };
    // 1. The very first requests of a session, all at once (the refresh race).
    const t0 = Date.now();
    const burst = await Promise.all(Array.from({ length: 12 }, () => context.request.get(`${BASE}/api/tasks`)));
    burst.forEach((b) => all.push({ round: r, how: "first burst", status: b.status(), ms: Date.now() - t0 }));
    // 2. Pages opened and left quickly, so requests are cut off mid-way.
    const page = await context.newPage();
    page.on("response", note("fast pages"));
    for (const p of ["/", "/calendar", "/tasks", "/", "/projects", "/"]) {
      await page.goto(`${BASE}${p}`, { waitUntil: "commit" }).catch(() => undefined);
      await page.waitForTimeout(150);
    }
    // 3. Several tabs of the same session at once.
    const tabs = await Promise.all([1, 2, 3].map(() => context.newPage()));
    tabs.forEach((t) => t.on("response", note("three tabs")));
    await Promise.all(tabs.map((t) => t.goto(`${BASE}/`, { waitUntil: "domcontentloaded" }).catch(() => undefined)));
    await page.waitForTimeout(3000);
    await context.close();
  }
} finally {
  await browser.close();
}
const count = {};
for (const x of all) count[`${x.how}: ${x.status}`] = (count[`${x.how}: ${x.status}`] ?? 0) + 1;
console.log(count);
const odd = all.filter((x) => x.status !== 200);
console.log(odd.length ? odd.slice(0, 20) : "no answer other than 200");
