"use client";

import { useEffect, useState } from "react";

const TICK_MS = 10_000;

/**
 * Milliseconds since data loaded, measured on the browser's own clock (so a browser
 * clock that is off doesn't matter). Starts over at 0 whenever `loadKey` changes, and
 * only ticks while `isTicking`.
 */
export function useElapsedMs(loadKey: string, isTicking: boolean): number {
  const [elapsed, setElapsed] = useState(0);
  const [seenKey, setSeenKey] = useState(loadKey);
  // Comparing with the last key seen during render is React's recommended alternative
  // to resetting state in an effect.
  if (loadKey !== seenKey) {
    setSeenKey(loadKey);
    setElapsed(0);
  }

  useEffect(() => {
    if (!isTicking) {
      return;
    }
    const startedAt = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - startedAt), TICK_MS);
    return () => clearInterval(id);
  }, [loadKey, isTicking]);

  return elapsed;
}
