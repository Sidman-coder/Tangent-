// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
// Node's native TypeScript runner needs the extension to resolve this module.
// @ts-expect-error Next's no-emit configuration omits allowImportingTsExtensions.
import { monthLinesThatFit, splitForCell } from "./month-fit.ts";

test("a 120px row (a 5-week month on a 778px-tall laptop window) fits 3 lines, not the old 4", () => {
  // Live 2026-11-28: rows were 120px, cells showed 3 two-line chips + "+N more"
  // (164px of content) and spilled into the next week.
  assert.equal(monthLinesThatFit(120), 3);
});

test("taller rows fit more lines, capped at 8; tiny rows still show one", () => {
  assert.equal(monthLinesThatFit(96), 2);
  assert.equal(monthLinesThatFit(180), 6);
  assert.equal(monthLinesThatFit(1000), 8);
  assert.equal(monthLinesThatFit(40), 1);
  assert.equal(monthLinesThatFit(0), 3);
  assert.equal(monthLinesThatFit(Number.NaN), 3);
});

test("the last line becomes '+N more' only when the tasks don't all fit", () => {
  assert.deepEqual(splitForCell(["a", "b", "c"], 3), { shown: ["a", "b", "c"], more: 0 });
  assert.deepEqual(splitForCell(["a", "b", "c", "d"], 3), { shown: ["a", "b"], more: 2 });
  assert.deepEqual(splitForCell(["a", "b"], 1), { shown: [], more: 2 });
  assert.deepEqual(splitForCell([], 3), { shown: [], more: 0 });
});
