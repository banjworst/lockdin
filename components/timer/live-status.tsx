"use client";

import { createContext, useContext, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { formatDuration } from "@/lib/goals/format";
import { createClient } from "@/lib/supabase/client";
import { OFF_THE_CLOCK, lockedInSeconds, toLiveStatus, type LiveStatus } from "@/lib/timer/live-status";
import { StatusPill } from "./status-pill";

const LiveStatusContext = createContext<Record<string, LiveStatus>>({});

/** Realtime filters take at most 100 values; past that, row-level security alone narrows what arrives. */
const MAX_FILTER_IDS = 100;

interface LiveStatusProviderProps {
  /** Statuses read on the server when the page loaded. */
  initial: Record<string, LiveStatus>;
  children: ReactNode;
}

/**
 * Keeps the given users' statuses current through Supabase Realtime. Row-level
 * security applies to Realtime too, so only statuses the viewer may see arrive.
 */
export function LiveStatusProvider({ initial, children }: LiveStatusProviderProps): ReactElement {
  const [statuses, setStatuses] = useState(initial);
  const userIds = Object.keys(initial).sort();
  const userIdsKey = userIds.join(",");

  useEffect(() => {
    if (!userIdsKey) {
      return;
    }
    const ids = userIdsKey.split(",");
    const watched = new Set(ids);
    const supabase = createClient();
    let isActive = true;
    const channel = supabase.channel(`statuses:${userIdsKey}`).on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "user_statuses",
        ...(ids.length <= MAX_FILTER_IDS ? { filter: `user_id=in.(${userIdsKey})` } : {}),
      },
      (payload) => {
        const row = payload.new as { user_id?: string; state?: string; updated_at?: string };
        if (row.user_id && watched.has(row.user_id)) {
          const userId = row.user_id;
          setStatuses((current) => ({ ...current, [userId]: toLiveStatus(row) }));
        }
      },
    );
    // Subscribe with the signed-in user's token so row-level security can tell who is asking.
    void supabase.realtime.setAuth().then(() => {
      if (isActive) {
        channel.subscribe();
      }
    });
    return () => {
      isActive = false;
      void supabase.removeChannel(channel);
    };
  }, [userIdsKey]);

  return <LiveStatusContext.Provider value={statuses}>{children}</LiveStatusContext.Provider>;
}

/** Every status the nearest LiveStatusProvider knows, by user id. */
export function useLiveStatuses(): Record<string, LiveStatus> {
  return useContext(LiveStatusContext);
}

const NOW_TICK_MS = 30_000;

/**
 * The browser's clock, refreshed every 30 seconds; null until the page is running in the
 * browser, so durations aren't rendered on the server and then disagree on hydration.
 */
export function useNowMs(): number | null {
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    const update = (): void => setNowMs(Date.now());
    const first = setTimeout(update, 0);
    const id = setInterval(update, NOW_TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return nowMs;
}

/** How long a Locked In user has been at it, e.g. "12m"; undefined otherwise or before the clock is known. */
export function useLockedInLabel(status: LiveStatus | undefined): string | undefined {
  const nowMs = useNowMs();
  const seconds = nowMs === null ? null : lockedInSeconds(status, nowMs);
  return seconds === null ? undefined : formatDuration(seconds);
}

interface LiveStatusPillProps {
  userId: string;
  /** Add how long they've been Locked In: "Locked In · 12m". */
  showDuration?: boolean;
}

/** A user's live status badge; must be inside a LiveStatusProvider that includes them. */
export function LiveStatusPill({ userId, showDuration = false }: LiveStatusPillProps): ReactElement {
  const status = useContext(LiveStatusContext)[userId] ?? OFF_THE_CLOCK;
  const duration = useLockedInLabel(showDuration ? status : undefined);
  return <StatusPill state={status.state} detail={duration} />;
}
