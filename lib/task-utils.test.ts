// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
// Node's native TypeScript runner needs the extension to resolve this module.
// @ts-expect-error Next's no-emit configuration omits allowImportingTsExtensions.
import { usableResources } from "./task-utils.ts";

test("dead '[object Object]' links are hidden; real links stay (live 2026-11-28)", () => {
  const links = [
    { label: "View in Canvas", url: "[object Object]" },
    { label: "View in Canvas", url: "https://fcs.instructure.com/courses/1/assignments/2" },
    { label: "Doc", url: "http://example.org/a" },
    { label: "Bad", url: "javascript:alert(1)" },
  ];
  assert.deepEqual(usableResources(links).map((l) => l.url), ["https://fcs.instructure.com/courses/1/assignments/2", "http://example.org/a"]);
  assert.deepEqual(usableResources(undefined), []);
});
