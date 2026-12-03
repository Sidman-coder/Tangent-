import { test, expect, hasSession, storageFor, type Page } from "./helpers";

// Bug bash B13: every pressable thing on a phone has a 44px hit area (the style
// guide's --tap). A control smaller than 44px passes when taps 22px from its
// centre still land on it (the pseudo-element hit area). Links inside a
// sentence are exempt (WCAG 2.5.8's inline exception). Each miss says what the
// tap landed on instead. Same measure as the sweep (D23), without the clicking.
const PAGES: Record<"A" | "B" | "signedOut", string[]> = {
  A: ["/", "/tasks", "/capture", "/calendar", "/projects/school", "/settings/context", "/settings/privacy"],
  B: ["/", "/capture", "/calendar", "/settings/context"],
  signedOut: ["/", "/signin", "/parents"],
};

async function misses(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const vis = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05 && !/inset\(50%\)/.test(s.clipPath);
    };
    const label = (el: Element) => (el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.tagName).trim().replace(/\s+/g, " ").slice(0, 50);
    const ctrls = Array.from(document.querySelectorAll('button, a[href], [role="button"], input:not([type=hidden]), select, textarea, [role="tab"], [role="switch"], [role="checkbox"]')).filter(vis);
    for (const el of ctrls) {
      const r = el.getBoundingClientRect();
      if (r.width >= 44 && r.height >= 44) continue;
      const parentText = (el.parentElement?.textContent ?? "").trim().length;
      if (el.tagName === "A" && getComputedStyle(el).display === "inline" && parentText > (el.textContent ?? "").trim().length + 20) continue;
      // A YouMap point shrunk by depth (D30): measured at full size only.
      const he = el as HTMLElement;
      if (el.closest(".you-map-stage") && r.height < he.offsetHeight - 0.5) continue;
      el.scrollIntoView({ block: "center", inline: "center" });
      const b = el.getBoundingClientRect();
      // Off screen even after scrolling (a skip link before focus): nothing to tap.
      if (b.bottom < 0 || b.right < 0 || b.top > innerHeight || b.left > innerWidth) continue;
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2, d = 21.5;
      // Under an open dialog's scrim: not tappable now, measured when the dialog is closed.
      const centre = document.elementFromPoint(cx, cy);
      if (centre && !(centre === el || el.contains(centre)) && /scrim|backdrop|overlay/i.test(String(centre.className))) continue;
      const probe = (x: number, y: number) => { const h = document.elementFromPoint(x, y); return { ok: !!h && (h === el || el.contains(h)), h }; };
      const pts = [probe(cx - d, cy), probe(cx + d, cy), probe(cx, cy - d), probe(cx, cy + d)];
      const w = r.width >= 44 || (pts[0].ok && pts[1].ok);
      const h = r.height >= 44 || (pts[2].ok && pts[3].ok);
      if (w && h) continue;
      const miss = pts.find((p) => !p.ok)?.h;
      const got = miss ? `${miss.tagName.toLowerCase()}.${String(miss.className).split(" ")[0]}` : "nothing";
      out.push(`${label(el)} ${Math.round(r.width)}x${Math.round(r.height)} (${w ? "" : "narrow"}${!w && !h ? "+" : ""}${h ? "" : "short"}; got ${got})`);
    }
    return out;
  });
}

for (const who of ["A", "B", "signedOut"] as const) {
  test.describe(`tap targets ${who}`, () => {
    test.beforeEach(({ }, info) => test.skip(info.project.name !== "phone-light", "phone-light only"));
    if (who !== "signedOut") test.skip(!hasSession(who), `no session file for ${who}`);
    test.use({ storageState: who === "signedOut" ? { cookies: [], origins: [] } : storageFor(who), reducedMotion: "reduce" });
    for (const path of PAGES[who]) {
      test(`${who} ${path}`, async ({ page }) => {
        await page.goto(path, { waitUntil: "networkidle" });
        await page.waitForTimeout(400);
        const found = await misses(page);
        for (const f of found) console.log(`${who} ${path}: ${f}`);
        expect(found).toEqual([]);
      });
    }
  });
}

// B21: the title button opens the task; B13 made it 44px tall, but it was only
// as wide as its words, so a short title ("Hw") was a 20px-wide target.
test.describe("short task title", () => {
  test.beforeEach(({ }, info) => test.skip(info.project.name !== "phone-light", "phone-light only"));
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B"), reducedMotion: "reduce" });

  test("its title is 44px wide to tap", async ({ page }) => {
    const title = "Hw";
    await page.goto("/signin");
    const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
    expect((await page.request.post("/api/tasks", { data: { action: "add_task", title, date: today, time: "23:45", durationMin: 15 } })).status()).toBe(200);
    try {
      await page.goto("/tasks", { waitUntil: "networkidle" });
      const btn = page.locator(".ui-task-title-button", { hasText: /^Hw$/ }).first();
      await expect(btn).toBeVisible();
      const box = await btn.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    } finally {
      const all = ((await (await page.request.get("/api/tasks")).json()) as { tasks: { id: string; title: string }[] }).tasks;
      for (const t of all.filter((t) => t.title === title)) await page.request.post("/api/tasks", { data: { action: "delete_task", id: t.id } });
    }
  });
});
