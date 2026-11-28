"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

/** The open session's time so far, rounded down to the minute so progress bars move once a minute. */
export interface LiveSession {
  goalId: string;
  elapsedSeconds: number;
}

/** A session that just ended, so that goal's progress bar can show what it added. */
export interface EndedSession {
  sessionId: string;
  goalId: string;
  addedSeconds: number;
}

interface LiveProgress {
  live: LiveSession | null;
  ended: EndedSession | null;
}

interface LiveProgressContextValue extends LiveProgress {
  publish: (next: LiveProgress) => void;
}

/** How long the "just added" highlight stays on the bar: the fill plus a short hold. */
export const ENDED_HIGHLIGHT_MS = 2000;

const LiveProgressContext = createContext<LiveProgressContextValue>({
  live: null,
  ended: null,
  publish: () => {},
});

/**
 * Shares the timer's open session with every progress bar on the page. The timer
 * publishes; bars read. Lives in the app layout so it survives page changes.
 */
export function LiveProgressProvider({ children }: { children: ReactNode }): ReactElement {
  const [state, setState] = useState<LiveProgress>({ live: null, ended: null });
  // The timer keeps its last result, so it can publish the same ended session again; show it once.
  const shownEndedId = useRef<string | null>(null);

  const publish = useCallback((next: LiveProgress) => {
    const isNewEnd = next.ended !== null && next.ended.sessionId !== shownEndedId.current;
    if (isNewEnd) {
      shownEndedId.current = next.ended!.sessionId;
    }
    setState((prev) => {
      const ended = isNewEnd ? next.ended : prev.ended;
      return sameLive(prev.live, next.live) && ended === prev.ended ? prev : { live: next.live, ended };
    });
  }, []);

  // The highlight plays once, on the page where the session ended; bars mounted later skip it.
  const endedId = state.ended?.sessionId;
  useEffect(() => {
    if (!endedId) {
      return;
    }
    const id = setTimeout(() => setState((prev) => ({ ...prev, ended: null })), ENDED_HIGHLIGHT_MS);
    return () => clearTimeout(id);
  }, [endedId]);

  const value = useMemo(() => ({ ...state, publish }), [state, publish]);
  return <LiveProgressContext.Provider value={value}>{children}</LiveProgressContext.Provider>;
}

function sameLive(a: LiveSession | null, b: LiveSession | null): boolean {
  return a?.goalId === b?.goalId && a?.elapsedSeconds === b?.elapsedSeconds;
}

export function useLiveProgress(): LiveProgressContextValue {
  return useContext(LiveProgressContext);
}
