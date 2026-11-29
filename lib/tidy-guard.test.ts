// Run with `npm test`. Bug bash K1: the background tidy must never move or drop
// the DUE line a quick capture was saved with.
import { test } from "node:test";
import assert from "node:assert/strict";
// Node's native TypeScript runner needs the extension to resolve this module.
// @ts-expect-error Next's no-emit configuration omits allowImportingTsExtensions.
import { keepDueLine } from "./tidy-guard.ts";

test("K1: a tidy that drops the DUE line gets it back as the last line", () => {
  const before = "DUE: Friday 2026-12-04";
  const tidied = "GOAL: A finished essay.\nFOCUS: outline; draft\nTIME: about 2 hours";
  assert.equal(keepDueLine(before, tidied), `${tidied}\n${before}`);
});

test("K1: a tidy that rewrites the DUE day can't change it", () => {
  const before = "DUE: Friday 2026-12-04";
  const tidied = "GOAL: Essay done.\nDUE: Tuesday 2026-12-01";
  assert.equal(keepDueLine(before, tidied), "GOAL: Essay done.\nDUE: Friday 2026-12-04");
});

test("K1: notes without a DUE line are left as the tidy wrote them", () => {
  assert.equal(keepDueLine("", "GOAL: x"), "GOAL: x");
  assert.equal(keepDueLine(undefined, "GOAL: x\nDUE: Monday 2026-12-07"), "GOAL: x\nDUE: Monday 2026-12-07");
});
