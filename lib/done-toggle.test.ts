// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Bug bash B32 (heuristic F01): a task's done toggle was named "Not done: x"
// once ticked, so a screen reader heard the action, not the state, and the
// pressed state said the opposite. The name stays "Done: x"; aria-pressed
// carries whether it's done.
const FILES = ["app/(app)/calendar/page.tsx", "components/calendar/AgendaView.tsx", "components/today/TodayRow.tsx", "components/ui/TaskRow.tsx"];

test("every done toggle keeps one name and says done-ness with aria-pressed", () => {
  for (const f of FILES) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /`Not done: \$\{/, `${f} still flips its name`);
    assert.match(src, /aria-pressed=/, `${f} lost aria-pressed`);
    assert.match(src, /aria-label=\{`Done: \$\{/, `${f} has no "Done:" name`);
  }
});
