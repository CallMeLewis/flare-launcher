import { useCallback, useEffect, useRef, useState } from "react";
import { backend, errorMessage } from "@/lib/backend";
import type { Install, SubscribedMod } from "@/lib/types";

export type SubscribedModsState = {
  mods: SubscribedMod[] | null;
  session: number | null;
  status: "loading" | "ready" | "error" | "signedOut";
  error: string;
  refreshing: boolean;
  refresh: () => Promise<void>;
};

const empty = { mods: null, session: null, status: "loading", error: "", refreshing: false } as const;

/** Check the local account separately from Workshop lookups. Switching accounts
 * must clear the previous inventory even if the next request fails. */
export function useSubscribedMods(install: Install | null | undefined, dayzDir: string, online: boolean) {
  const [state, setState] = useState<Omit<SubscribedModsState, "refresh">>(empty);
  const latest = useRef(0);
  const active = useRef<number | null>(null);
  const refresh = useCallback(
    async (onlyIfChanged = false, fresh = false) => {
      if (!install) return;
      const observed = latest.current;
      const session = await backend.subscriptionSession().catch(() => null);
      if (observed !== latest.current) return;
      if (onlyIfChanged && session === active.current) return;
      const request = ++latest.current;
      const changed = session !== active.current;
      active.current = session;
      if (session === null) {
        setState({ ...empty, status: "signedOut" });
        return;
      }
      setState((previous) => ({ ...(changed ? empty : previous), session, refreshing: true }));
      try {
        const mods = await backend.subscribedMods(dayzDir, session, online, fresh);
        if (request !== latest.current) return;
        if (!mods) active.current = null;
        setState(mods ? { ...empty, mods, session, status: "ready" } : { ...empty, status: "signedOut" });
      } catch (e) {
        if (request === latest.current) setState({ ...empty, status: "error", error: errorMessage(e) });
      }
    },
    [install, dayzDir, online],
  );

  const invalidate = useCallback(() => {
    latest.current++;
  }, []);
  useEffect(() => {
    if (!install) {
      active.current = null;
      setState({ ...empty, status: install === undefined ? "loading" : "ready" });
      return;
    }
    void refresh();
    const check = () => void refresh(true);
    const focus = () => void refresh(!online);
    let timer: ReturnType<typeof setInterval> | undefined;
    const watch = () => {
      clearInterval(timer);
      if (!document.hidden) timer = setInterval(check, 5000);
    };
    const visibility = () => {
      watch();
      if (!document.hidden) check();
    };
    watch();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", focus);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      invalidate();
      clearInterval(timer);
      window.removeEventListener("focus", focus);
    };
  }, [install, refresh, online, invalidate]);
  return { ...state, refresh: useCallback(() => refresh(false, true), [refresh]) };
}
