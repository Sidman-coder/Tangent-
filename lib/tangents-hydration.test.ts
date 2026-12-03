// Run with `npm test`. Bug bash B35: /tangents threw React #418 (hydration
// mismatch). The server always renders "Loading your Tangents…", but the
// page's first client render read the shared list, which the sidebar's copy of
// the hook may already have loaded (or failed) before the page hydrated. The
// first render must match the server's, whatever the shared list holds.
import * as nodeModule from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

type Resolve = (specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) => unknown;
(nodeModule as unknown as { registerHooks: (h: { resolve: Resolve }) => void }).registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) specifier = new URL(`../${specifier.slice(2)}`, import.meta.url).href;
    if ((specifier.startsWith(".") || specifier.startsWith("file:")) && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

void Promise.all([
  import("../components/tangents/useTangents") as Promise<typeof import("../components/tangents/useTangents")>,
  import("react"),
  import("react-dom/server"),
]).then(([{ loadTangents, useTangents }, React, { renderToString }]) => {
  test("useTangents: the first render is the server's (loading), even after the list loaded", async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ paths: [{ id: "p1", title: "Debate" }] }), { status: 200 })) as typeof fetch;
    try {
      await loadTangents();
    } finally {
      globalThis.fetch = realFetch;
    }
    function Probe() {
      const { paths } = useTangents();
      return React.createElement("p", null, paths === null ? "loading" : `loaded ${paths.length}`);
    }
    assert.equal(renderToString(React.createElement(Probe)), "<p>loading</p>");
  });
});
