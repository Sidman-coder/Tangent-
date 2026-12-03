// Run with `npm test`. Bug bash K3: two Canvas syncs for one student at once
// (two tabs, a page load and the Sync button) each read "not imported yet" and
// each added the event. Concurrent calls with one key now share one run.
import { test } from "node:test";
import assert from "node:assert/strict";
// Node's native TypeScript runner needs the extension to resolve this module.
// @ts-expect-error Next's no-emit configuration omits allowImportingTsExtensions.
import { singleFlight } from "./single-flight.ts";

test("K3: overlapping runs for one key run once and share the result", async () => {
  let runs = 0;
  const work = () => new Promise<number>((r) => setTimeout(() => r(++runs), 20));
  const [a, b] = await Promise.all([singleFlight("user-1", work), singleFlight("user-1", work)]);
  assert.equal(runs, 1);
  assert.equal(a, 1);
  assert.equal(b, 1);
});

test("K3: different keys run separately, and a finished run frees its key", async () => {
  let runs = 0;
  const work = async () => ++runs;
  await Promise.all([singleFlight("a", work), singleFlight("b", work)]);
  assert.equal(runs, 2);
  await singleFlight("a", work);
  assert.equal(runs, 3);
});

test("K3: a failed run frees its key too", async () => {
  await assert.rejects(singleFlight("x", async () => { throw new Error("boom"); }));
  assert.equal(await singleFlight("x", async () => 7), 7);
});
