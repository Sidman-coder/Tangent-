"use client";

// The student's Tangents (GET /api/path), shared by the sidebar's Projects
// list, the Projects page and /tangents, so all three show the same list and
// a reload in one updates the others. Client only.

import { useEffect, useSyncExternalStore } from "react";
import type { Path } from "@/lib/types";
import { friendlyError } from "@/lib/friendly-error";

export type PathWithCounts = Path & {
  counts: { work: number; ideas: number; kept: number; done: number };
};

type Snapshot = { paths: PathWithCounts[] | null; error: string | null };

let snapshot: Snapshot = { paths: null, error: null };
let inflight: Promise<void> | null = null;
const listeners = new Set<(s: Snapshot) => void>();

function publish(next: Snapshot) {
  snapshot = next;
  listeners.forEach((fn) => fn(snapshot));
}

/** Fetches the list again; calls made while one is in flight share it. */
export function loadTangents(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch("/api/path", { cache: "no-store" });
      if (!res.ok) throw new Error(`Couldn't load your Tangents (${res.status})`);
      const data = (await res.json()) as { paths?: PathWithCounts[] };
      publish({ paths: data.paths ?? [], error: null });
    } catch (e) {
      publish({ paths: snapshot.paths ?? [], error: friendlyError(e, "Couldn't load your Tangents.") });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

const SERVER: Snapshot = { paths: null, error: null };
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The list, loaded fresh when the component mounts. While hydrating, the
 *  first render is the server's (loading), even when another copy of this hook
 *  has already loaded the list: reading it there was React #418 (B35). */
export function useTangents() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => SERVER);
  useEffect(() => {
    void loadTangents();
  }, []);
  return { paths: state.paths, error: state.error, reload: loadTangents };
}
