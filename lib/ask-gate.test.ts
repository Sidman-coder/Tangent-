// Run with `npm test`.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

type T = Parameters<typeof import("./ask-gate").worthAsking>[0];
const t = (x: Record<string, unknown>) => ({ id: "x", date: "2026-11-30", time: "", completed: false, ...x }) as unknown as T;

void (import("./ask-gate") as Promise<typeof import("./ask-gate")>).then(({ worthAsking }) => {

  test("no questions for an appointment at a time the student gave (review 2026-11-28)", () => {
  assert.equal(worthAsking(t({ title: "Dentist appointment" }), "dentist appointment next Tuesday at 4:15pm"), false);
  assert.equal(worthAsking(t({ title: "Call grandma" }), "call grandma tomorrow"), false);
  assert.equal(worthAsking(t({ title: "Soccer practice", kind: "commitment" }), "soccer practice"), false);
  assert.equal(worthAsking(t({ title: "Unit 3 quiz", source: "canvas" }), "Unit 3 quiz"), false);
});

  test("questions stay for work they can sharpen", () => {
  assert.equal(worthAsking(t({ title: "English essay on Gatsby" }), "english essay on gatsby due friday"), true);
  assert.equal(worthAsking(t({ title: "Study for chem test" }), "study for chem test on thursday"), true);
  assert.equal(worthAsking(t({ title: "Study for chem test" }), "study for chem test thursday at 4pm"), true);
  assert.equal(worthAsking(t({ title: "Organize the robotics team fundraiser" }), "organize the robotics team fundraiser"), true);
});

  test("K14: no questions after an appointment, a commitment or an errand, whatever its words", () => {
    assert.equal(worthAsking(t({ title: "Soccer practice", time: "17:00" }), "soccer practice wednesday 5-7"), false);
    assert.equal(worthAsking(t({ title: "Driving test", time: "10:00" }), "driving test saturday 10am"), false);
    assert.equal(worthAsking(t({ title: "Pick up my sister from dance" }), "pick up my sister from dance on friday"), false);
    assert.equal(worthAsking(t({ title: "Return library books to the library" }), "return library books to the library"), false);
    assert.equal(worthAsking(t({ title: "Chem lab report", commitment: "fixed" }), "chem lab report"), false, "the type it was saved with decides");
    assert.equal(worthAsking(t({ title: "Write college essay" }), "write my college essay"), true);
  });
});
