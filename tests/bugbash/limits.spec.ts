import { test, expect, hasSession, storageFor } from "./helpers";

// Bug bash B7 and B8, live: the friendly 429 and the length limit. Account B
// (fresh). Runs once (laptop-light): the write limit leaves B paused for a
// minute, so the test waits it out before finishing.
test.describe.serial("limits", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "laptop-light", "one project is enough"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("B8: a 5,000-character title is refused in plain words; long notes are fine", async ({ request }) => {
    const title = "Long ".repeat(1000);
    const r = await request.post("/api/tasks", { data: { action: "add_task", title, date: "2026-12-20" } });
    expect(r.status()).toBe(413);
    expect(await r.json()).toEqual({ ok: false, code: "too_long", error: "That's too long to save. Shorten it and try again." });
    const tasks = JSON.stringify(await (await request.get("/api/tasks")).json());
    expect(tasks).not.toContain("Long Long Long Long");
    // Notes up to 20,000 go through.
    const ok = await request.post("/api/tasks", { data: { action: "add_task", title: "Bugbash long notes", date: "2026-12-20", notes: "n".repeat(5000) } });
    expect(ok.status(), await ok.text()).toBe(200);
    const id = (await ok.json()).task?.id;
    if (id) await request.post("/api/tasks", { data: { action: "delete_task", id } });
  });

  test("B7: a burst of writes gets a friendly 429 with Retry-After", async ({ request }) => {
    test.setTimeout(180_000);
    let first429: { n: number; retry: string | null; body: unknown } | null = null;
    for (let n = 1; n <= 200 && !first429; n++) {
      const r = await request.post("/api/events", { data: { type: "bugbash_noop" } });
      if (r.status() === 429) first429 = { n, retry: r.headers()["retry-after"] ?? null, body: await r.json() };
    }
    console.log("first 429 at write", first429?.n, "retry-after", first429?.retry);
    expect(first429).not.toBeNull();
    expect(first429!.n).toBeGreaterThan(100);
    expect(first429!.body).toEqual({ ok: false, code: "rate_limited", error: "That's a lot at once. Wait a minute, then try again." });
    expect(Number(first429!.retry)).toBeGreaterThan(0);
    // Reads still work while writes are paused.
    expect((await request.get("/api/state")).status()).toBe(200);
    // Wait it out, so B is usable for whatever runs next. Retry-After is when the
    // next write fits; the window is sliding, so the whole burst only clears a
    // full window after the last write it counted (D49).
    await new Promise((r) => setTimeout(r, 61_000));
    expect((await request.post("/api/events", { data: { type: "bugbash_noop" } })).status()).not.toBe(429);
  });

  test("B7: sign-in code checks are limited per email", async ({ playwright }, info) => {
    const anon = await playwright.request.newContext({ baseURL: info.project.use.baseURL, storageState: { cookies: [], origins: [] } });
    const statuses: number[] = [];
    // A malformed code answers 400 before Supabase is asked; it still counts.
    for (let i = 0; i < 11; i++) statuses.push((await anon.post("/auth/verify", { data: { email: "bugbash-limit@example.invalid", token: "1" } })).status());
    console.log("verify statuses", statuses.join(","));
    expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
    await anon.dispose();
  });
});
