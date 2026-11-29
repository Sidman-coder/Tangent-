// Bug bash B1: a freshly issued Supabase JWT can carry an `iat` a moment ahead
// of PostgREST's clock. PostgREST then refuses it (401, code PGRST303 "JWT
// issued at future") without running the query, so the same request is safe
// to send again once the clock has caught up. Without this, the first read
// after a session refresh failed the whole page (an empty 500).

type Fetch = typeof fetch;

/** Waits between tries, in ms. A skew is at most a few seconds. */
export const SKEW_RETRY_DELAYS = [600, 1500];

export async function isJwtFromFuture(res: Response): Promise<boolean> {
  if (res.status !== 401) return false;
  const body = await res.clone().text().catch(() => "");
  return body.includes("PGRST303");
}

/** Wraps a fetch so a PGRST303 refusal is retried after a short wait. */
export function withJwtSkewRetry(inner: Fetch, delays: readonly number[] = SKEW_RETRY_DELAYS, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): Fetch {
  return (async (input: Parameters<Fetch>[0], init?: Parameters<Fetch>[1]) => {
    let res = await inner(input, init);
    for (const ms of delays) {
      if (!(await isJwtFromFuture(res))) return res;
      await sleep(ms);
      res = await inner(input, init);
    }
    return res;
  }) as Fetch;
}
