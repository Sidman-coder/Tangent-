// Run with `npm test`. Open Canvas must never carry the feed's private token.
import assert from "node:assert/strict";
import { test } from "node:test";

type Mod = typeof import("./canvas-home-url");
void (import("./canvas-home-url.ts" as string) as Promise<Mod>).then(({ canvasHomeUrl }) => {
  test("Open Canvas keeps the school's host and drops the private feed link", () => {
    const secret = "user_AbC123secretTOKEN";
    for (const url of [`https://school.instructure.com/feeds/calendars/${secret}.ics`, `webcal://school.instructure.com/feeds/calendars/${secret}.ics?k=${secret}`]) {
      assert.equal(canvasHomeUrl(url), "https://school.instructure.com");
    }
  });
  test("Open Canvas is left out when the link can't be read", () => {
    assert.equal(canvasHomeUrl("not a link"), null);
    assert.equal(canvasHomeUrl("javascript:alert(1)"), null);
  });
});
