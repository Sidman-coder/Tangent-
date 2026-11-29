// Bug bash Phase 2 (security): server-side length limits on every text field
// a route accepts, checked once in withUser (lib/request-context.ts) before the
// route runs. Over a limit, the request is refused (413) with a plain sentence,
// never cut quietly. Routes may still trim further (e.g. a fact to 300). Pure.

export const TOO_LONG_MESSAGE = "That's too long to save. Shorten it and try again.";

/** Whole JSON body. A full state import (PUT /api/state) is the largest. */
export const MAX_BODY_BYTES = 1_000_000;
/** Names, titles, labels, ids: one line. */
export const SHORT_TEXT = 500;
/** Notes, answers, anything not named below. */
export const DEFAULT_TEXT = 10_000;
/** What a student says or pastes, and chat history the app sends back. */
export const LONG_TEXT = 20_000;

const SHORT_KEY = /^(?:title|name|label|email|school|color|colour|timezone|kind|action|op|mode|status|date|time|day|start|end|due|type|.*Id|id|ids|.*Name|.*Title|alias)$/;
const LONG_KEY = /^(?:content|text|message|messages|transcript|said|request|requestText|planGoal|notes|description|fact|answer|reply|draft)$/;
/** Per-route exceptions: the context import reads a pasted document. */
const ROUTE_LIMITS: Record<string, Record<string, number>> = {
  "/api/context": { text: 80_000 },
};

export function limitFor(pathname: string, key: string | null): number {
  if (key !== null) {
    const special = ROUTE_LIMITS[pathname]?.[key];
    if (special) return special;
    if (LONG_KEY.test(key)) return LONG_TEXT;
    if (SHORT_KEY.test(key)) return SHORT_TEXT;
  }
  return DEFAULT_TEXT;
}

/** The first string field over its limit, or null. Strings in arrays take the
 *  array's key; nested objects use their own keys. */
export function tooLongField(pathname: string, body: unknown): { field: string; limit: number; length: number } | null {
  const walk = (v: unknown, key: string | null, path: string, depth: number): { field: string; limit: number; length: number } | null => {
    if (depth > 20) return null;
    if (typeof v === "string") {
      const limit = limitFor(pathname, key);
      return v.length > limit ? { field: path || "(body)", limit, length: v.length } : null;
    }
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        const hit = walk(v[i], key, `${path}[${i}]`, depth + 1);
        if (hit) return hit;
      }
      return null;
    }
    if (v && typeof v === "object") {
      for (const [k, child] of Object.entries(v as Record<string, unknown>)) {
        const hit = walk(child, k, path ? `${path}.${k}` : k, depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  };
  return walk(body, null, "", 0);
}
