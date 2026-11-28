// Run with `npm test`. Same resolve hook as ics.test.ts.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) specifier = new URL(`../${specifier.slice(2)}`, import.meta.url).href;
    if ((specifier.startsWith(".") || specifier.startsWith("file:")) && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

type Mod = typeof import("./canvas-repair");
void (import("./canvas-repair") as Promise<Mod>).then(({ canvasEventUrl, hasBrokenCanvasLink, duplicateCanvasIds }) => {
  test("a Canvas event's URL is read as text, never '[object Object]' (review 2026-11-28)", () => {
    assert.equal(canvasEventUrl({ params: {}, val: "https://fcs.instructure.com/courses/1/assignments/2" }), "https://fcs.instructure.com/courses/1/assignments/2");
    assert.equal(canvasEventUrl("https://x.instructure.com/a"), "https://x.instructure.com/a");
    assert.equal(canvasEventUrl(undefined), "");
    assert.equal(canvasEventUrl({ params: {} }), "");
  });

  test("the stored broken link is recognised so a sync can repair it", () => {
    assert.equal(hasBrokenCanvasLink({ resources: [{ label: "View in Canvas", url: "[object Object]" }] }), true);
    assert.equal(hasBrokenCanvasLink({ resources: [{ label: "View in Canvas", url: "https://x.instructure.com/a" }] }), false);
    assert.equal(hasBrokenCanvasLink({}), false);
  });

  test("copies of one event (same externalId and day) keep one, the done one if any", () => {
    const rows = [
      { id: "a", externalId: "event-assignment-2845664", date: "2026-11-30", completed: false },
      { id: "b", externalId: "event-assignment-2845664", date: "2026-11-30", completed: true },
      { id: "c", externalId: "event-assignment-2845664", date: "2026-11-30", completed: false },
      { id: "d", externalId: "event-assignment-1", date: "2026-11-30", completed: false },
      { id: "e", externalId: "event-assignment-1", date: "2026-12-07", completed: false },
      { id: "f", date: "2026-11-30", completed: false },
    ];
    assert.deepEqual(duplicateCanvasIds(rows).sort(), ["a", "c"]);
    assert.deepEqual(duplicateCanvasIds([]), []);
  });
});
