import fs from "node:fs";
import { test, expect, hasSession, storageFor, watch, sidewaysScroll, type Account, type Page } from "./helpers";
import { SIGNED_IN, SIGNED_OUT } from "./routes";

// Bug bash Phase 2.1: click everything. Every page loads clean and lays out
// (all 4 projects, A, B, signed out); every visible control is clicked
// (B and signed out, phone-light and laptop-light: D19). AI routes are stubbed,
// so the sweep spends nothing; destructive controls and mailto are skipped;
// browser dialogs are dismissed. Results: docs/bugbash/raw/sweep/*.json.

const AI = /\/api\/(chat|voice|voice-browser|voice-token|grill|path-intake|daily-brief|short-titles|brief-sources\/find|rounds\/review|proactive)(\?|$)/;
const SKIP = /delete|remove|forget|sign ?out|log ?out|reset|clear|disconnect|erase|wipe|discard|leave|revoke|start over|redo setup|deny|continue with google/i; // Google: leaves the site (D29)
const CLICK_PROJECTS = new Set(["phone-light", "laptop-light"]);

type Issue = { page: string; kind: string; detail: string };

async function stubAi(page: Page) {
  await page.route(AI, (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: "AI stubbed by the bug-bash sweep." }) }));
}
const allow = (url: string, status: number) => AI.test(new URL(url).pathname) && status === 503;
/** The browser's own line for a stubbed AI call. */
const STUB_LINE = /^Failed to load resource: the server responded with a status of 503/;

async function layout(page: Page, path: string, phone: boolean): Promise<Issue[]> {
  const issues: Issue[] = [];
  const side = await sidewaysScroll(page);
  if (side > 1) issues.push({ page: path, kind: "sideways-scroll", detail: `${side}px` });
  const found = await page.evaluate((phone) => {
    const out: { kind: string; detail: string }[] = [];
    const vis = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && r.bottom + window.scrollY > 0 && r.right > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05 && s.clip !== "rect(0px, 0px, 0px, 0px)" && !/inset\(50%\)/.test(s.clipPath);
    };
    const label = (el: Element) => (el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.getAttribute("title") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 50);
    const ctrls = Array.from(document.querySelectorAll('button, a[href], [role="button"], input:not([type=hidden]), select, textarea, [role="tab"], [role="switch"], [role="checkbox"]')).filter(vis);
    if (phone) {
      for (const el of ctrls) {
        const r = el.getBoundingClientRect();
        // Inline links inside prose are exempt (WCAG 2.5.8 inline exception).
        if (el.tagName === "A" && el.closest("p, li") && !(el as HTMLElement).className) continue;
        if (r.width >= 44 && r.height >= 44) continue;
        // WCAG 2.5.8's inline exception: a link inside a sentence sizes with the text.
        const parentText = (el.parentElement?.textContent ?? "").trim().length;
        if (el.tagName === "A" && getComputedStyle(el).display === "inline" && parentText > (el.textContent ?? "").trim().length + 20) continue;
        // The style guide allows a smaller visible control with a 44px hit area
        // (a pseudo-element): probe 22px out from the centre in each direction.
        const hits = (x: number, y: number) => { const h = document.elementFromPoint(x, y); return !!h && (h === el || el.contains(h)); };
        el.scrollIntoView({ block: "center", inline: "center" });
        const b = el.getBoundingClientRect();
        const cx = b.left + b.width / 2, cy = b.top + b.height / 2, d = 21.5;
        const w = r.width >= 44 || (hits(cx - d, cy) && hits(cx + d, cy));
        const h = r.height >= 44 || (hits(cx, cy - d) && hits(cx, cy + d));
        // What a missed probe landed on instead (a covering neighbour, or the clipping parent).
        const miss = [[cx - d, cy], [cx + d, cy], [cx, cy - d], [cx, cy + d]].map(([x, y]) => document.elementFromPoint(x, y)).find((m) => !m || !(m === el || el.contains(m)));
        const got = miss ? `${miss.tagName.toLowerCase()}.${String(miss.className).split(" ")[0]}` : "nothing";
        if (!w || !h) out.push({ kind: "tap-target", detail: `${label(el)} ${Math.round(r.width)}x${Math.round(r.height)} (hit ${w ? "" : "narrow"}${!w && !h ? "+" : ""}${h ? "" : "short"}; got ${got})` });
      }
    }
    // Cut-off text: one-line text clipped without an ellipsis.
    for (const el of Array.from(document.querySelectorAll("body *")).filter(vis)) {
      const h = el as HTMLElement;
      if (!Array.from(h.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim())) continue;
      const s = getComputedStyle(h);
      if ((s.overflowX === "hidden" || s.overflow === "hidden") && h.scrollWidth > h.clientWidth + 2 && s.textOverflow !== "ellipsis" && !/-webkit-box/.test(s.display)) {
        out.push({ kind: "cut-off-text", detail: `${label(h)} (${h.scrollWidth}>${h.clientWidth})` });
      }
    }
    // Overlap: two visible controls whose boxes overlap, in the same layer.
    const pinned = (el: Element): Element | null => {
      for (let e: Element | null = el; e; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return e;
      return null;
    };
    // The part of a control you can see: its box cut by every scrolling or
    // clipping ancestor (a slot scrolled out of the week grid isn't on screen).
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      let left = r.left, top = r.top, right = r.right, bottom = r.bottom;
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.overflowX === "visible" && s.overflowY === "visible") continue;
        const c = e.getBoundingClientRect();
        left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom);
      }
      return { left, top, right, bottom };
    };
    const boxes = ctrls.map((el) => ({ el, r: shown(el) }));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        if (pinned(a.el) !== pinned(b.el)) continue;
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 4 && y > 4) out.push({ kind: "overlap", detail: `${label(a.el)} / ${label(b.el)}` });
      }
    }
    window.scrollTo(0, 0);
    return out.slice(0, 60);
  }, phone);
  for (const f of found) issues.push({ page: path, ...f });
  // Hidden under the tab bar: at the bottom of the page, the last content ends above it.
  if (phone) {
    const hidden = await page.evaluate(async () => {
      const bar = document.querySelector(".app-tabbar") as HTMLElement | null;
      if (!bar || !bar.offsetParent) return null;
      window.scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((r) => setTimeout(r, 300));
      const top = bar.getBoundingClientRect().top;
      const main = document.querySelector("main") ?? document.body;
      let bottom = 0;
      let who = "";
      for (const el of Array.from(main.querySelectorAll("*"))) {
        if (bar.contains(el) || el.closest(".app-tabbar, [role=dialog], [aria-live]")) continue;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        if (!r.height || s.position === "fixed" || s.visibility === "hidden") continue;
        const text = (el as HTMLElement).innerText?.trim();
        if (r.bottom > bottom && text) { bottom = r.bottom; who = text.slice(0, 40); }
      }
      window.scrollTo(0, 0);
      return bottom > top + 1 ? `${who} ends at ${Math.round(bottom)}, bar at ${Math.round(top)}` : null;
    });
    if (hidden) issues.push({ page: path, kind: "under-tab-bar", detail: hidden });
  }
  return issues;
}

async function controls(page: Page): Promise<string[]> {
  return page.evaluate((skip) => {
    const vis = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && r.bottom + window.scrollY > 0 && r.right > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const els = Array.from(document.querySelectorAll('button, a[href], [role="button"], [role="tab"], [role="switch"], [role="checkbox"], input[type=checkbox], input[type=radio], summary, select'))
      // Inside an inert region (the folded sidebar list) a control is off by design.
      .filter((el) => vis(el) && !el.closest("[inert]") && !(el as HTMLButtonElement).disabled && el.getAttribute("aria-disabled") !== "true");
    const re = new RegExp(skip, "i");
    const seenKeys: Record<string, number> = {};
    return els.map((el) => {
      const name = (el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.getAttribute("title") || (el as HTMLInputElement).name || el.tagName).trim().replace(/\s+/g, " ").replace(/\|/g, "/").slice(0, 60);
      const href = el.getAttribute("href") || "";
      const base = `${el.tagName}:${name}`;
      seenKeys[base] = (seenKeys[base] ?? 0) + 1;
      const i = encodeURIComponent(`${base}:${seenKeys[base]}`).replace(/[^A-Za-z0-9%_.-]/g, "_");
      el.setAttribute("data-bb", i);
      const skipIt = re.test(name) || href.startsWith("mailto:") || href.startsWith("tel:");
      return `${i}|${el.tagName.toLowerCase()}|${name}|${href}|${skipIt ? "skip" : ""}`;
    });
  }, SKIP.source);
}

type Seen = ReturnType<typeof watch>;

async function clickAll(page: Page, path: string, seen: Seen): Promise<{ issues: Issue[]; log: string[] }> {
  const issues: Issue[] = [];
  const log: string[] = [];
  const list = (await controls(page)).slice(0, 45);
  const origin = new URL(page.url()).origin;
  for (const row of list) {
    const [idx, tag, name, href, skip] = row.split("|");
    if (skip) { log.push(`SKIP ${tag} "${name}" ${href}`); continue; }
    if (href && /^https?:/.test(href) && !href.startsWith(origin)) { log.push(`EXTERNAL "${name}" ${href}`); continue; }
    if (!(await page.locator(`[data-bb="${idx}"]`).count())) {
      await page.goto(path, { waitUntil: "networkidle" });
      await controls(page);
    }
    const el = page.locator(`[data-bb="${idx}"]`).first();
    if (!(await el.isVisible().catch(() => false))) { log.push(`GONE "${name}"`); continue; }
    // Inside a closed disclosure (the sidebar's recents once "Projects" closes it): inert
    // and clipped, so no one can reach it, though Playwright still counts it visible (D50).
    if (await el.evaluate((n) => !!n.closest("[inert]"), undefined, { timeout: 1500 }).catch(() => false)) { log.push(`INERT "${name}"`); continue; }
    // An already-selected filter, tab or option doing nothing on click is right, not dead.
    const current = await el.evaluate((n) => ["aria-pressed", "aria-selected", "aria-checked", "aria-current"].some((a) => { const v = n.getAttribute(a); return v !== null && v !== "false"; }), undefined, { timeout: 1500 }).catch(() => false);
    const before = { url: page.url(), errs: seen.pageErrors.length + seen.consoleErrors.length, bad: seen.badResponses.length };
    await page.evaluate(() => {
      const w = window as unknown as { __bbMut: number };
      w.__bbMut = 0;
      new MutationObserver((m) => { w.__bbMut += m.length; }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    }).catch(() => {});
    let reqs = 0;
    const onReq = () => { reqs++; };
    page.on("request", onReq);
    // A file picker, a download or a focus move is a response too.
    let other = 0;
    const onOther = () => { other++; };
    page.on("filechooser", onOther);
    page.on("download", onOther);
    const focusBefore = await page.evaluate(() => { const a = document.activeElement; return a ? a.outerHTML.slice(0, 200) : ""; }).catch(() => "");
    const t0 = Date.now();
    let covered = false;
    // Behind an open sheet (its scrim or panel): not tappable now, by design (D37). A
    // sheet the previous click opened may still be animating shut, so close and retry once.
    const isCovered = (e: unknown) => /class="[^"]*(scrim|backdrop|overlay|sheet|dialog)[^"]*"[^\n]*intercepts pointer events/.test(String(e));
    const why = (e: unknown) => { const ls = String(e).split("\n"); return (ls.filter((l) => /intercepts pointer|not stable|not visible|outside of the viewport|detached/.test(l)).pop() ?? ls[0]).trim().slice(0, 160); };
    try {
      await el.click({ timeout: 4000 });
    } catch (e) {
      let err: unknown = e;
      if (isCovered(err)) {
        await page.keyboard.press("Escape").catch(() => {});
        await page.keyboard.press("Escape").catch(() => {});
        await page.waitForTimeout(600);
        try { await el.click({ timeout: 4000 }); err = null; } catch (e2) { err = e2; }
      }
      if (err) {
        covered = isCovered(err);
        if (!covered) issues.push({ page: path, kind: "unclickable", detail: `"${name}": ${why(err)}` });
      }
    }
    await page.waitForTimeout(700);
    // A download link's file is built server-side first (/api/export takes over 700 ms), so give it time (D38).
    if (other === 0 && /^<a [^>]*\bdownload\b/.test(await el.evaluate((n) => n.outerHTML.slice(0, 200), undefined, { timeout: 1500 }).catch(() => ""))) {
      await page.waitForEvent("download", { timeout: 8000 }).catch(() => {});
    }
    const mut = await page.evaluate(() => (window as unknown as { __bbMut?: number }).__bbMut ?? -1).catch(() => -1);
    page.off("request", onReq);
    page.off("filechooser", onOther);
    page.off("download", onOther);
    if (covered) { log.push(`COVERED "${name}"`); continue; }
    const focusAfter = await page.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? a.outerHTML.slice(0, 200) : ""; }).catch(() => "");
    // Timed: a click that navigates away leaves no element, and an untimed evaluate waits for it forever (D37).
    const clickedFocus = await el.evaluate((n) => n.outerHTML.slice(0, 200), undefined, { timeout: 1500 }).catch(() => "");
    if (focusAfter && focusAfter !== focusBefore && focusAfter !== clickedFocus) other++;
    const moved = page.url() !== before.url;
    // A click that changes nothing: no navigation, no DOM change, no request.
    const here = href && new URL(href, page.url()).pathname === new URL(before.url).pathname;
    if (!moved && mut === 0 && reqs === 0 && tag !== "select" && tag !== "input" && !here && !current && other === 0) issues.push({ page: path, kind: "dead-click", detail: `${tag} "${name}"` });
    // Stuck loading: a busy indicator still up after 10 s.
    const busy = page.locator('[aria-busy="true"]').or(page.getByText(/^(Loading|Saving|Thinking|Working)…?$/)).first();
    if (await busy.isVisible().catch(() => false)) {
      await page.waitForTimeout(10_000);
      if (await busy.isVisible().catch(() => false)) issues.push({ page: path, kind: "stuck-loading", detail: `after "${name}"` });
    }
    const newErrs = [...seen.pageErrors, ...seen.consoleErrors].slice(before.errs);
    const newBad = seen.badResponses.slice(before.bad);
    const what = moved ? "NAV " + new URL(page.url()).pathname : mut > 0 ? "DOM" : reqs ? "REQ" : "NONE";
    log.push(`${what} ${tag} "${name}" ${Date.now() - t0}ms${newErrs.length ? " ERR " + newErrs.join(" | ") : ""}${newBad.length ? " HTTP " + newBad.join(",") : ""}`);
    if (moved) {
      await page.goto(path, { waitUntil: "networkidle" });
      await controls(page);
    } else {
      await page.keyboard.press("Escape").catch(() => {});
      await page.keyboard.press("Escape").catch(() => {});
    }
  }
  return { issues, log };
}

for (const acct of ["A", "B", "signedOut"] as Account[]) {
  test.describe(`sweep ${acct}`, () => {
    test.skip(!hasSession(acct), `no session file for ${acct}`);
    test.use({ storageState: storageFor(acct) ?? { cookies: [], origins: [] } });
    for (const path of acct === "signedOut" ? SIGNED_OUT : SIGNED_IN) {
      test(`${acct} ${path}`, async ({ page }, info) => {
        test.setTimeout(600_000);
        const phone = info.project.name.startsWith("phone");
        const dark = info.project.name.endsWith("dark");
        await page.addInitScript((t) => { try { localStorage.setItem("tangent-theme", t); } catch { /* private mode */ } }, dark ? "dark" : "light");
        page.on("dialog", (d) => { d.dismiss().catch(() => {}); });
        await stubAi(page);
        // The What Tangent knows map drifts slowly on purpose (pauses on hover and focus,
        // still under reduced motion); Playwright can't click a moving node, so that page
        // is swept still (D24). On a laptop /settings opens it too (D51).
        if (path === "/settings/context" || path === "/settings") await page.emulateMedia({ reducedMotion: "reduce" });
        const seen = watch(page, { allowStatus: allow });
        const resp = await page.goto(path, { waitUntil: "networkidle" });
        await page.waitForTimeout(600);
        const issues: Issue[] = [];
        if (path !== "/no-such-page" && (resp?.status() ?? 0) >= 400) issues.push({ page: path, kind: "http", detail: String(resp?.status()) });
        issues.push(...(await layout(page, path, phone)));
        const nErr = seen.consoleErrors.length + seen.pageErrors.length;
        const nBad = seen.badResponses.length;
        for (const e of [...seen.consoleErrors, ...seen.pageErrors]) if (!STUB_LINE.test(e)) issues.push({ page: path, kind: "console", detail: e });
        for (const e of seen.badResponses) issues.push({ page: path, kind: "bad-response", detail: e });
        let log: string[] = [];
        if (acct !== "A" && CLICK_PROJECTS.has(info.project.name)) {
          // D34/D37: Home's once-a-day question opens as a modal sheet; close it the way a
          // student does ("Not now", checked above for layout) so the page under it is swept.
          const notNow = page.getByRole("button", { name: "Not now" });
          if (await notNow.isVisible().catch(() => false)) { await notNow.click(); await page.waitForTimeout(400); }
          const r = await clickAll(page, path, seen);
          issues.push(...r.issues);
          log = r.log;
          for (const e of [...seen.consoleErrors, ...seen.pageErrors].slice(nErr)) if (!STUB_LINE.test(e)) issues.push({ page: path, kind: "console-after-click", detail: e });
          for (const e of seen.badResponses.slice(nBad)) issues.push({ page: path, kind: "bad-response-after-click", detail: e });
        }
        const file = `docs/bugbash/raw/sweep/${info.project.name}-${acct}-${path.replace(/\//g, "_") || "_"}.json`;
        fs.writeFileSync(file, JSON.stringify({ path, acct, project: info.project.name, url: page.url(), issues, log }, null, 1));
        if (issues.length) console.log(`${info.project.name} ${acct} ${path}: ${issues.length} issues`);
        expect.soft(issues.filter((i) => !["tap-target", "cut-off-text", "overlap"].includes(i.kind))).toEqual([]);
      });
    }
  });
}
