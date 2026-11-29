import { test, expect, hasSession, storageFor } from "./helpers";

// Bug bash B10: a redirect thrown while app/(app)/loading.tsx streams trips
// Next 14's client router (React error #310). Every old address and every app
// open (/ with no tg_entered cookie) must land cleanly.
const CASES: { from: string; to: string; entered: boolean }[] = [
  { from: "/", to: "/capture", entered: false },
  { from: "/", to: "/", entered: true },
  { from: "/?capture=1", to: "/capture", entered: true },
  { from: "/today", to: "/", entered: true },
  { from: "/ai", to: "/", entered: true },
  { from: "/path", to: "/tangents", entered: true },
  { from: "/settings/connectors", to: "/settings/schedule", entered: true },
  { from: "/settings/your-tangent", to: "/settings/context", entered: true },
];

test.describe("redirects land cleanly", () => {
  test.skip(!hasSession("B"), "no session file for B");
  test.use({ storageState: storageFor("B") });
  for (const c of CASES) {
    test(`${c.from} (entered: ${c.entered}) -> ${c.to}`, async ({ page, context, baseURL }) => {
      await context.clearCookies({ name: "tg_entered" });
      if (c.entered) await context.addCookies([{ name: "tg_entered", value: "1", url: baseURL! }]);
      const errors: string[] = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
      page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
      await page.goto(c.from, { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);
      expect(new URL(page.url()).pathname).toBe(c.to);
      expect(errors).toEqual([]);
    });
  }
});
