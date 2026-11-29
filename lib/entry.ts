// The capture home (/capture) is the first screen each time the app is opened.
// It sets this session cookie (no expiry, so it ends with the browser session);
// middleware.ts sends a visit to / without it to /capture first.
export const ENTERED_COOKIE = "tg_entered";

/** Client-only: mark this browser session as having passed the capture home. */
export function markEntered(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${ENTERED_COOKIE}=1; path=/; SameSite=Lax`;
}

/** Old addresses (bookmarks, notifications). After the gate, so a signed-out
 *  visit still goes to sign-in and comes back here. */
const LEGACY: Record<string, string> = { "/today": "/", "/ai": "/", "/path": "/tangents" };

/** Where a signed-in visit goes before rendering, or null to stay. Run in
 *  middleware, not the page: a redirect() thrown while app/(app)/loading.tsx
 *  streams trips Next 14's client router (React error #310, bug bash B10).
 *  Links to / with a query (?ask=1) keep their meaning; ?capture=1 opens the
 *  capture home ready to record. */
export function entryRedirect(pathname: string, params: URLSearchParams, entered: boolean): string | null {
  const legacy = LEGACY[pathname];
  if (legacy) return params.toString() ? `${legacy}?${params.toString()}` : legacy;
  if (pathname !== "/") return null;
  if (params.get("capture") === "1") return "/capture?capture=1";
  if (!entered && Array.from(params.keys()).length === 0) return "/capture";
  return null;
}
