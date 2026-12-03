"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { fetchRetry401 } from "@/lib/retry-401";
import type { AppState } from "@/lib/types";
import { browserTimezone } from "@/lib/time";

type Ctx = {
  state: AppState | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  saveState: (next: AppState) => Promise<boolean>;
};

const AppStateContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetchRetry401("/api/tasks", { cache: "no-store" });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as AppState;
      setState(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load state");
    } finally {
      setLoading(false);
    }
  }, []);

  // Poll so all pages stay in sync. A hidden tab doesn't poll: with every request
  // now loading the workspace from shared storage, background tabs were paying for
  // reads nobody was looking at. Refreshes immediately on becoming visible again.
  useEffect(() => {
    void refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 4000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const saveState = useCallback(async (next: AppState) => {
    try {
      const res = await fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { state: AppState };
      setState(data.state);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
      return false;
    }
  }, []);

  const value = useMemo(
    () => ({ state, loading, error, refresh, saveState }),
    [state, loading, error, refresh, saveState]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used within AppStateProvider");
  return ctx;
}

/** The student's IANA timezone (profiles.timezone); the browser's until the
 *  profile loads. Calendar-day decisions on the client go through this. */
export function useUserTimezone(): string {
  const { state } = useAppState();
  return state?.user.timezone ?? browserTimezone();
}

/** Development only (app/dev/*): a fixed state with no fetching, so a screen
 *  can be looked at and profiled without a signed-in account. */
export function MockAppStateProvider({ state, children }: { state: AppState; children: React.ReactNode }) {
  const value = useMemo<Ctx>(
    () => ({ state, loading: false, error: null, refresh: async () => {}, saveState: async () => true }),
    [state]
  );
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}
