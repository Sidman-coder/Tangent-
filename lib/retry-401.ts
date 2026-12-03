// Round 8 Step 4: GET /api/tasks once answered 401 for a moment to a signed-in
// student, then 200 with the same cookie. A read that gets a 401 is asked once
// more after a short wait; a second 401 stands. Reads only: never a write.

const WAIT_MS = 600;

export async function fetchRetry401(url: string, init?: RequestInit, opts: { fetch?: typeof fetch; waitMs?: number } = {}): Promise<Response> {
  const get = opts.fetch ?? fetch;
  const first = await get(url, init);
  if (first.status !== 401) return first;
  await new Promise((r) => setTimeout(r, opts.waitMs ?? WAIT_MS));
  return get(url, init);
}
