// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Next's no-emit configuration omits allowImportingTsExtensions.
import { unknownWorkNote } from "./path-format.ts";

// Bug bash B31 (heuristic F04): a thing the student already does, with no
// detail, said "It'll ask before suggesting anything." right above the moves
// Tangent had already suggested under it.
test("an unknown activity promises to ask first only while nothing is suggested", () => {
  assert.equal(unknownWorkNote(0), "Tangent doesn't know what this is yet. It'll ask before suggesting anything.");
  assert.equal(unknownWorkNote(1), "Tangent doesn't know what this is yet.");
  assert.doesNotMatch(unknownWorkNote(3), /ask before suggesting/);
});
