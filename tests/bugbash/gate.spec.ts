import { test, expect, hasSession, storageFor } from "./helpers";

// Bug bash Phase 2 security: the gate, live against the production build.
// Unit rules: lib/auth-gate.test.ts. Waitlist and under-13 need accounts the
// bash doesn't have (never type passwords); they're covered there.
const PAGES = ["/today", "/capture", "/calendar", "/projects", "/tasks", "/tangents", "/ai", "/path", "/settings", "/settings/account", "/settings/data", "/settings/waitlist"];
const APIS: [string, string][] = [
  ["POST", "/api/account/delete"], ["GET", "/api/actions"], ["POST", "/api/age"], ["GET", "/api/ai-activity"], ["DELETE", "/api/ai-activity"],
  ["POST", "/api/brief-config"], ["POST", "/api/brief-sources/find"], ["POST", "/api/canvas/connect"], ["POST", "/api/canvas/disconnect"],
  ["GET", "/api/canvas/status"], ["POST", "/api/capacity"], ["GET", "/api/changesets"], ["POST", "/api/changesets/x/confirm"],
  ["POST", "/api/changesets/x/undo"], ["PATCH", "/api/changesets/x"], ["POST", "/api/chat"], ["GET", "/api/commitments"], ["POST", "/api/confirm"],
  ["GET", "/api/context"], ["GET", "/api/context/usage"], ["POST", "/api/daily-brief"], ["POST", "/api/events"], ["GET", "/api/export"],
  ["GET", "/api/follow-up"], ["POST", "/api/grill"], ["GET", "/api/grill-queue"], ["GET", "/api/notifications"], ["POST", "/api/onboarding"],
  ["DELETE", "/api/onboarding"], ["POST", "/api/opened"], ["GET", "/api/path"], ["POST", "/api/path-intake"], ["GET", "/api/plans"],
  ["POST", "/api/proactive"], ["GET", "/api/questions"], ["POST", "/api/reschedule"], ["POST", "/api/reset"], ["GET", "/api/rounds"],
  ["GET", "/api/rounds/review"], ["GET", "/api/sessions"], ["GET", "/api/settings"], ["POST", "/api/short-titles"], ["GET", "/api/state"],
  ["PUT", "/api/state"], ["GET", "/api/tasks"], ["POST", "/api/today"], ["POST", "/api/voice"], ["POST", "/api/voice-browser"],
  ["POST", "/api/voice-token"], ["POST", "/api/waitlist"],
];

test.describe("gate signed out", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "laptop-light", "one project is enough"));
  test.use({ storageState: { cookies: [], origins: [] } });

  test("every app page goes to sign-in, / shows the landing page", async ({ page }) => {
    const bad: string[] = [];
    for (const path of PAGES) {
      const r = await page.goto(path);
      const url = new URL(page.url());
      if (url.pathname !== "/signin") bad.push(`${path} -> ${url.pathname} (${r?.status()})`);
      else if (path !== "/" && url.searchParams.get("next") !== path) bad.push(`${path}: next=${url.searchParams.get("next")}`);
    }
    await page.goto("/");
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.locator("body")).not.toContainText("Today");
    expect(bad, bad.join("\n")).toEqual([]);
  });

  test("every API answers 401 and leaks nothing", async ({ request }) => {
    const bad: string[] = [];
    for (const [method, path] of APIS) {
      const r = await request.fetch(path, { method, data: method === "GET" ? undefined : {}, maxRedirects: 0 });
      const text = await r.text();
      if (r.status() !== 401) bad.push(`${method} ${path}: ${r.status()} ${text.slice(0, 80)}`);
      if (/at \w+ \(|\.ts:\d+|select |insert into|supabase|postgres/i.test(text)) bad.push(`${method} ${path} leaks: ${text.slice(0, 120)}`);
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });

  test("/dev is 404 in production; cron needs its secret; health is per-student", async ({ request }) => {
    for (const path of ["/dev", "/dev/app/today", "/dev/capture"]) expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
    for (const path of ["/api/cron/canvas", "/api/cron/daily-brief", "/api/cron/proactive"]) {
      expect((await request.get(path)).status(), path).toBe(401);
      expect((await request.get(path, { headers: { authorization: "Bearer wrong" } })).status(), `${path} wrong secret`).toBe(401);
    }
    // /api/health reports the signed-in student's own counts (StorageStatus), so it's gated too.
    expect((await request.get("/api/health")).status()).toBe(401);
  });

  test("a sign-in next= can't leave the site", async ({ page }) => {
    for (const next of ["https://evil.example", "//evil.example", "/\evil.example", "javascript:alert(1)"]) {
      await page.goto(`/signin?next=${encodeURIComponent(next)}`);
      expect(new URL(page.url()).host).toBe(new URL(test.info().project.use.baseURL!).host);
    }
  });
});

test.describe("gate signed in", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "laptop-light", "one project is enough"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });
  test("owner-only pages are 404 for a student; /dev too", async ({ page }) => {
    // D18: under app/(app)/loading.tsx the 404 streams with status 200; what
    // matters is the content: the normal 404 page, nothing of the admin list.
    await page.goto("/settings/waitlist");
    await expect(page.getByRole("heading", { name: "This page isn't here." })).toBeVisible();
    await expect(page.getByText("Approve people")).toHaveCount(0);
    expect((await page.goto("/dev/app/today"))?.status()).toBe(404);
    // Signed in, /signin and the holding pages go home.
    for (const path of ["/signin", "/waitlist", "/not-yet"]) {
      await page.goto(path);
      expect(new URL(page.url()).pathname, path).toBe("/");
    }
  });
});
