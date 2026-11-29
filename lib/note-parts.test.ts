import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Next's no-emit configuration omits allowImportingTsExtensions.
import { noteParts } from "./note-parts.ts";

test("splits labelled notes into parts", () => {
  assert.deepEqual(noteParts("GOAL: Learn the chords.\nTIME: 30 mins"), [
    { label: "Goal", text: "Learn the chords." },
    { label: "Time", text: "30 mins" },
  ]);
});

test("a lone GOAL stays prose unless asked to split", () => {
  assert.equal(noteParts("GOAL: Film 3 reels"), null);
  assert.deepEqual(noteParts("GOAL: Film 3 reels", true), [{ label: "Goal", text: "Film 3 reels" }]);
});

test("plain notes are not split", () => {
  assert.equal(noteParts("Bring the poster board", true), null);
});

// Bug bash B29: the step sheet showed "…on Friday, 2026-12-04 at 15:30." and
// Time "about 2 sessions of 40 min DUE: 2026-12-04 15:30".
test("dates read like a person wrote them and DUE gets its own line", () => {
  assert.deepEqual(noteParts("GOAL: Be ready for the algebra test on Friday, 2026-12-04 at 15:30.\nTIME: about 2 sessions of 40 min\nDUE: 2026-12-04 15:30"), [
    { label: "Goal", text: "Be ready for the algebra test on Friday, Dec 4 at 3:30 PM." },
    { label: "Time", text: "about 2 sessions of 40 min" },
    { label: "Due", text: "Dec 4 3:30 PM" },
  ]);
  assert.deepEqual(noteParts("DUE: Friday 2026-12-04"), [{ label: "Due", text: "Friday Dec 4" }]);
  // Times already written for people are left alone.
  assert.deepEqual(noteParts("GOAL: Start at 4:30 pm.\nTIME: 09:05"), [
    { label: "Goal", text: "Start at 4:30 pm." },
    { label: "Time", text: "9:05 AM" },
  ]);
});
