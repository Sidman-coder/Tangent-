// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
// Node's native TypeScript runner needs the extension to resolve this module.
// @ts-expect-error Next's no-emit configuration omits allowImportingTsExtensions.
import { worthAsking } from "./ask-gate.ts";

test("no questions for an appointment at a time the student gave (review 2026-11-28)", () => {
  assert.equal(worthAsking({ title: "Dentist appointment" }, "dentist appointment next Tuesday at 4:15pm"), false);
  assert.equal(worthAsking({ title: "Call grandma" }, "call grandma tomorrow"), false);
  assert.equal(worthAsking({ title: "Soccer practice", kind: "commitment" }, "soccer practice"), false);
  assert.equal(worthAsking({ title: "Unit 3 quiz", source: "canvas" }, "Unit 3 quiz"), false);
});

test("questions stay for work they can sharpen", () => {
  assert.equal(worthAsking({ title: "English essay on Gatsby" }, "english essay on gatsby due friday"), true);
  assert.equal(worthAsking({ title: "Study for chem test" }, "study for chem test on thursday"), true);
  assert.equal(worthAsking({ title: "Study for chem test" }, "study for chem test thursday at 4pm"), true);
  assert.equal(worthAsking({ title: "Organize the robotics team fundraiser" }, "organize the robotics team fundraiser"), true);
});
