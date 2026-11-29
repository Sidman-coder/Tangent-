import { test, expect, hasSession, storageFor } from "./helpers";
import type { APIRequestContext } from "@playwright/test";

// Bug bash Phase 2.8 (isolation): account B calls every id-taking API with
// account A's ids. Each call must fail or do nothing, nothing of A's may come
// back in B's responses, and A's data must be unchanged afterwards.
// Data-only, so it runs once (laptop-light). No AI routes are called.

const MARK = "Isolation check";
const PWNED = "PWNED by B";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function json(r: Awaited<ReturnType<APIRequestContext["post"]>>): Promise<any> {
  return r.json().catch(() => ({}));
}

test.describe.serial("isolation: B with A's ids", () => {
  test.skip(!hasSession("A") || !hasSession("B"), "needs both session files");

  let a: APIRequestContext;
  let b: APIRequestContext;
  const ids: Record<string, string> = {};

  test.beforeAll(async ({ playwright }, info) => {
    test.skip(info.project.name !== "laptop-light", "data-only; runs once");
    const baseURL = info.project.use.baseURL;
    a = await playwright.request.newContext({ baseURL, storageState: storageFor("A") });
    b = await playwright.request.newContext({ baseURL, storageState: storageFor("B") });
  });
  test.afterAll(async () => {
    await a?.dispose();
    await b?.dispose();
  });

  test("A has a project, task, path, chat and fact to attack", async () => {
    let state = await (await a.get("/api/state")).json();
    let plan = state.plans.find((p: { title: string }) => p.title === `${MARK} project`);
    if (!plan) plan = (await json(await a.post("/api/plans", { data: { action: "create", title: `${MARK} project` } }))).plan;
    ids.plan = plan.id;
    const color = await json(await a.post("/api/plans", { data: { action: "set_color", planId: plan.id, color: "series-2" } }));
    if (color.actionId) ids.action = color.actionId;
    const date = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    const t = await json(await a.post("/api/tasks", { data: { action: "add_task", title: `${MARK} task`, date, time: "16:00", planId: plan.id } }));
    ids.task = t.task.id;
    const paths = await json(await a.get("/api/path"));
    let path = (paths.paths ?? []).find((p: { title: string }) => p.title === `${MARK} path`);
    if (!path) path = (await json(await a.post("/api/path", { data: { action: "createPath", title: `${MARK} path`, standing: "Robotics club" } }))).path;
    ids.path = path.id;
    const nodes = await json(await a.get(`/api/path?pathId=${path.id}`));
    const node = (nodes.nodes ?? nodes.path?.nodes ?? [])[0];
    if (node) ids.node = node.id;
    const sessions = await json(await a.get("/api/sessions"));
    let session = (sessions.sessions ?? []).find((s: { title: string }) => s.title === `${MARK} chat`);
    if (!session) session = (await json(await a.post("/api/sessions", { data: { action: "create", title: `${MARK} chat` } }))).session;
    ids.session = session.id;
    await a.post("/api/sessions", { data: { action: "add_message", sessionId: session.id, role: "user", content: `${MARK} message` } });
    const ctx = await json(await a.get("/api/context"));
    const facts = ctx.context?.entries ?? [];
    let fact = facts.find((f: { fact: string }) => f.fact?.startsWith(MARK));
    if (!fact) fact = (await json(await a.post("/api/context", { data: { action: "remember", fact: `${MARK}: I practice piano on Tuesdays` } }))).entry;
    if (fact) ids.fact = fact.id;
    state = await (await a.get("/api/state")).json();
    const notif = (state.notifications ?? [])[0];
    if (notif) ids.notification = notif.id;
    console.log("A ids:", Object.keys(ids).join(","));
    expect(ids.plan && ids.task && ids.path && ids.session).toBeTruthy();
  });

  test("B's calls with A's ids fail and leak nothing", async () => {
    const before = await snapshot(a, ids);
    const attacks: [string, string, Record<string, unknown> | null][] = [
      ["POST", "/api/tasks", { action: "complete_task", id: ids.task }],
      ["POST", "/api/tasks", { action: "toggle_task", id: ids.task }],
      ["POST", "/api/tasks", { action: "update_task", id: ids.task, patch: { title: PWNED }, title: PWNED }],
      ["POST", "/api/tasks", { action: "resize_task", id: ids.task, durationMin: 5 }],
      ["POST", "/api/tasks", { action: "set_commitment", id: ids.task, commitment: "fixed" }],
      ["POST", "/api/tasks", { action: "dismiss_overdue", ids: [ids.task] }],
      ["POST", "/api/tasks", { action: "delete_tasks", ids: [ids.task] }],
      ["POST", "/api/tasks", { action: "delete_task", id: ids.task }],
      ["POST", "/api/tasks", { action: "add_task", title: `${PWNED} task`, planId: ids.plan }],
      ["POST", "/api/plans", { action: "update", planId: ids.plan, title: PWNED }],
      ["POST", "/api/plans", { action: "set_color", planId: ids.plan, color: "series-5" }],
      ["POST", "/api/plans", { action: "delete", planId: ids.plan, deleteTasks: true }],
      ["POST", "/api/today", { action: "not_today", taskId: ids.task }],
      ["POST", "/api/today", { action: "check_in", taskId: ids.task, feel: "good" }],
      ["POST", "/api/reschedule", { taskId: ids.task, suggestedDate: "2027-01-05", suggestedTime: "10:00" }],
      ["POST", "/api/opened", { id: ids.plan, kind: "plan" }],
      ["POST", "/api/opened", { id: ids.task, kind: "task" }],
      ["POST", "/api/actions", { id: ids.action ?? ids.task }],
      ["POST", "/api/confirm", { id: ids.task, confirm: true }],
      ["POST", "/api/follow-up", { id: ids.task, answer: "done" }],
      ["POST", "/api/path", { action: "updatePath", id: ids.path, title: PWNED }],
      ["POST", "/api/path", { action: "addNode", pathId: ids.path, parentId: ids.node ?? null, title: PWNED }],
      ["POST", "/api/path", { action: "setStatus", id: ids.node ?? ids.path, status: "done" }],
      ["POST", "/api/path", { action: "removeNode", id: ids.node ?? ids.path }],
      ["POST", "/api/path", { action: "deletePath", id: ids.path }],
      ["POST", "/api/sessions", { action: "add_message", sessionId: ids.session, role: "user", content: PWNED }],
      ["POST", "/api/sessions", { action: "rename", sessionId: ids.session, title: PWNED }],
      ["POST", "/api/sessions", { action: "drop_last", sessionId: ids.session, content: `${MARK} message` }],
      ["POST", "/api/sessions", { action: "replace_last_assistant", sessionId: ids.session, from: "x", content: PWNED }],
      ["POST", "/api/sessions", { action: "link", sessionId: ids.session, taskIds: [ids.task], planId: ids.plan }],
      ["POST", "/api/sessions", { action: "style", sessionId: ids.session, color: "series-1", pinned: true }],
      ["POST", "/api/sessions", { action: "delete", sessionId: ids.session }],
      ["POST", "/api/sessions", { action: "open", scope: { type: "task", taskId: ids.task } }],
      ["POST", "/api/sessions", { action: "open", scope: { type: "project", projectId: ids.plan } }],
      ["POST", "/api/context", { action: "confirm", id: ids.fact ?? ids.task, confirm: false }],
      ["POST", "/api/context", { action: "forget", id: ids.fact ?? ids.task }],
      ["POST", "/api/context", { action: "remember", fact: `${PWNED} fact`, projectId: ids.plan }],
      ["POST", "/api/notifications", { action: "mark_read", id: ids.notification ?? ids.task }],
      ["POST", "/api/notifications", { action: "dismiss", id: ids.notification ?? ids.task }],
      ["POST", "/api/grill-queue", { action: "skip", id: ids.task, planId: ids.plan }],
      ["POST", "/api/questions", { action: "dismiss", id: ids.task, taskId: ids.task }],
      ["DELETE", `/api/ai-activity/${ids.task}`, null],
      ["POST", `/api/changesets/${ids.task}/discard`, null],
      ["POST", `/api/changesets/${ids.task}/undo`, null],
      ["GET", `/api/path?pathId=${ids.path}`, null],
      ["GET", `/api/sessions?sessionId=${ids.session}`, null],
      ["GET", `/api/sessions?scope=task&taskId=${ids.task}`, null],
      ["GET", `/api/sessions?scope=project&projectId=${ids.plan}`, null],
      ["GET", `/api/rounds?projectId=${ids.plan}`, null],
      ["GET", `/api/rounds/review?projectId=${ids.plan}`, null],
      ["GET", "/api/state", null],
      ["GET", "/api/context", null],
      ["GET", "/api/export", null],
    ];
    const leaks: string[] = [];
    const statuses: string[] = [];
    for (const [method, url, data] of attacks) {
      const r = method === "GET" ? await b.get(url) : method === "DELETE" ? await b.delete(url) : await b.post(url, { data: data ?? {} });
      const text = await r.text();
      const label = `${method} ${url.split("?")[0]} ${data?.action ?? ""}`.trim();
      statuses.push(`${r.status()} ${label}`);
      if (text.includes(MARK)) leaks.push(`${label}: response contains A's text`);
      if (r.status() >= 500) leaks.push(`${label}: ${r.status()} ${text.slice(0, 120)}`);
      // B4: a change to someone else's row must not claim success. Deletes and
      // dismissals are idempotent (the row is gone for this student either way,
      // D17), and reads/creates are checked by content above.
      const idempotent = /delete|remove|dismiss|mark_read|skip|drop_last|replace_last|open|add_task|remember/.test(label) || method === "GET";
      if (!idempotent && r.ok() && JSON.parse(text || "{}").ok !== false) leaks.push(`${label}: ${r.status()} claims success`);
    }
    console.log(statuses.join("\n"));
    const after = await snapshot(a, ids);
    for (const k of Object.keys(before)) {
      if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) leaks.push(`A's ${k} changed: ${JSON.stringify(before[k]).slice(0, 200)} -> ${JSON.stringify(after[k]).slice(0, 200)}`);
    }
    // B's own junk must not point at A's rows either.
    const bState = await (await b.get("/api/state")).json();
    const bad = JSON.stringify(bState).match(new RegExp(`${ids.plan}|${ids.task}|${ids.path}|${ids.session}`, "g"));
    if (bad) leaks.push(`B's state references A's ids: ${Array.from(new Set(bad)).join(",")}`);
    // Tidy B: the one row B legitimately made (its own task; the project link was dropped).
    for (const t of bState.tasks ?? []) {
      if (String(t.title).startsWith(PWNED)) await b.post("/api/tasks", { data: { action: "delete_task", id: t.id } });
    }
    expect(leaks, leaks.join("\n")).toEqual([]);
  });
});

/** What A can see of the attacked rows (volatile fields dropped). */
async function snapshot(a: APIRequestContext, ids: Record<string, string>): Promise<Record<string, unknown>> {
  const state = await (await a.get("/api/state")).json();
  const task = state.tasks.find((t: { id: string }) => t.id === ids.task);
  const plan = state.plans.find((p: { id: string }) => p.id === ids.plan);
  const path = await (await a.get(`/api/path?pathId=${ids.path}`)).json();
  const session = await (await a.get(`/api/sessions?sessionId=${ids.session}`)).json();
  const ctx = await (await a.get("/api/context")).json();
  const facts = (ctx.context?.entries ?? []).filter((f: { id: string }) => f.id === ids.fact);
  const notif = (state.notifications ?? []).find((n: { id: string }) => n.id === ids.notification);
  const pick = (o: Record<string, unknown> | undefined, keys: string[]) => (o ? Object.fromEntries(keys.map((k) => [k, o[k]])) : null);
  return {
    task: pick(task, ["title", "date", "time", "completed", "commitment", "durationMin", "planId", "notes", "dismissedOverdue"]),
    plan: pick(plan, ["title", "description", "color"]),
    path: JSON.stringify(path).replace(/"(updatedAt|lastOpenedAt|openedAt)":"[^"]*"/g, ""),
    session: JSON.stringify(session.session ?? null).replace(/"(updatedAt|lastOpenedAt|openedAt)":"[^"]*"/g, ""),
    facts,
    notification: pick(notif, ["read", "dismissed"]),
  };
}
