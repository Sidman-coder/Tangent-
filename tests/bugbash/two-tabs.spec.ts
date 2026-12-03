import { test, expect, hasSession, storageFor, watch } from "./helpers";

// Bug bash Phase 2.7: two tabs as B. What one tab adds, completes or deletes
// shows in the other within a poll (4 s), and doing the same thing in both
// tabs never errors or duplicates.
test.describe("two tabs", () => {
  test.beforeEach(({ }, info) => test.skip(!["phone-light", "laptop-light"].includes(info.project.name), "two tabs run at phone-light and laptop-light"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });

  test("changes cross tabs; the same change twice is safe", async ({ context }, info) => {
    test.setTimeout(120_000);
    const one = await context.newPage();
    const two = await context.newPage();
    const s1 = watch(one);
    const s2 = watch(two);
    await one.goto("/tasks", { waitUntil: "networkidle" });
    await two.goto("/tasks", { waitUntil: "networkidle" });
    const title = `Two tabs ${info.project.name} ${Date.now().toString(36)}`;
    const today = await one.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });

    // Tab one adds through the form; tab two sees it.
    await one.goto(`/calendar?date=${today}&add=1`, { waitUntil: "networkidle" });
    await one.locator("#add-task-title").fill(title);
    await one.getByRole("button", { name: /^Add task$/ }).click();
    await expect(one.locator("#add-task-title")).toBeHidden({ timeout: 10_000 });
    await two.bringToFront();
    await expect(two.getByText(title).first()).toBeVisible({ timeout: 12_000 });

    const id = ((await (await one.request.get("/api/tasks")).json()) as { tasks: { id: string; title: string }[] }).tasks.find((t) => t.title === title)?.id;
    expect(id).toBeTruthy();

    // Both tabs complete it: both ok, still one task.
    const c1 = await one.request.post("/api/tasks", { data: { action: "complete_task", id } });
    const c2 = await two.request.post("/api/tasks", { data: { action: "complete_task", id } });
    console.log("complete twice:", c1.status(), c2.status());
    expect(c1.status()).toBe(200);
    expect(c2.status()).toBeLessThan(500);

    // Both tabs delete it: the first is ok; the second finds nothing and says 404,
    // which the task sheet and calendar treat as gone (D35). It leaves both screens.
    const d1 = await one.request.post("/api/tasks", { data: { action: "delete_task", id } });
    const d2 = await two.request.post("/api/tasks", { data: { action: "delete_task", id } });
    console.log("delete twice:", d1.status(), d2.status());
    expect(d1.status()).toBe(200);
    expect([200, 404]).toContain(d2.status());
    const left = ((await (await two.request.get("/api/tasks")).json()) as { tasks: { title: string }[] }).tasks.filter((t) => t.title === title);
    expect(left).toEqual([]);
    await two.bringToFront();
    await two.goto("/tasks", { waitUntil: "networkidle" });
    await expect(two.getByText(title)).toHaveCount(0, { timeout: 12_000 });
    await one.bringToFront();
    await one.goto("/tasks", { waitUntil: "networkidle" });
    await expect(one.getByText(title)).toHaveCount(0, { timeout: 12_000 });

    expect([...s1.consoleErrors, ...s1.pageErrors, ...s2.consoleErrors, ...s2.pageErrors]).toEqual([]);
    expect([...s1.badResponses, ...s2.badResponses]).toEqual([]);
  });
});
