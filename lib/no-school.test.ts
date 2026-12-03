// Run with `npm test`. Bug bash K18: a "no school" day the student states.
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

void (import("./no-school") as Promise<typeof import("./no-school")>).then(({ statedNoSchoolDay }) => {
  // Saturday, Nov 28, 2026, noon in New York.
  const at = new Date("2026-11-28T17:00:00Z");
  const tz = "America/New_York";
  test("K18: a no-school day the student says is read to its date", () => {
    assert.equal(statedNoSchoolDay("no school friday", tz, at), "2026-12-04");
    assert.equal(statedNoSchoolDay("There's no school on Monday", tz, at), "2026-11-30");
    assert.equal(statedNoSchoolDay("school is cancelled tomorrow", tz, at), "2026-11-29");
    assert.equal(statedNoSchoolDay("we have no school Dec 7", tz, at), "2026-12-07");
    assert.equal(statedNoSchoolDay("no school 12/11", tz, at), "2026-12-11");
    assert.equal(statedNoSchoolDay("day off school next wednesday", tz, at), "2026-12-02");
  });
  test("K18: other school talk is not a day off", () => {
    assert.equal(statedNoSchoolDay("no school work tonight", tz, at), null);
    assert.equal(statedNoSchoolDay("after school friday study chem", tz, at), null);
    assert.equal(statedNoSchoolDay("no school", tz, at), null, "no day named");
    assert.equal(statedNoSchoolDay("is there no school friday?", tz, at), null, "a question, not a statement");
  });
});
