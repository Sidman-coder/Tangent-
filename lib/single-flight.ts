// One run at a time per key, in this server process: a second caller while the
// first is still running gets the first one's result instead of starting its
// own. Bug bash K3 (overlapping Canvas syncs added the same event twice).
// Across server instances the database's unique index is the backstop.

const running = new Map<string, Promise<unknown>>();

export function singleFlight<T>(key: string, run: () => Promise<T>): Promise<T> {
  const current = running.get(key) as Promise<T> | undefined;
  if (current) return current;
  const p = run().finally(() => running.delete(key));
  running.set(key, p);
  return p;
}
