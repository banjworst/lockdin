"use client";

import { createContext, useContext, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { asStatusState, type StatusState } from "@/lib/timer/constants";
import { StatusPill } from "./status-pill";

const LiveStatusContext = createContext<Record<string, StatusState>>({});

interface LiveStatusProviderProps {
  /** Statuses read on the server when the page loaded. */
  initial: Record<string, StatusState>;
  children: ReactNode;
}

/**
 * Keeps the given users' statuses current through Supabase Realtime. Row-level
 * security applies to Realtime too, so only statuses the viewer may see arrive.
 */
export function LiveStatusProvider({ initial, children }: LiveStatusProviderProps): ReactElement {
  const [statuses, setStatuses] = useState(initial);
  const userIdsKey = Object.keys(initial).sort().join(",");

  useEffect(() => {
    if (!userIdsKey) {
      return;
    }
    const supabase = createClient();
    let isActive = true;
    const channel = supabase.channel(`statuses:${userIdsKey}`).on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_statuses", filter: `user_id=in.(${userIdsKey})` },
      (payload) => {
        const row = payload.new as { user_id?: string; state?: string };
        if (row.user_id) {
          const userId = row.user_id;
          setStatuses((current) => ({ ...current, [userId]: asStatusState(row.state) }));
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
export function useLiveStatuses(): Record<string, StatusState> {
  return useContext(LiveStatusContext);
}

/** A user's live status badge; must be inside a LiveStatusProvider that includes them. */
export function LiveStatusPill({ userId }: { userId: string }): ReactElement {
  const statuses = useContext(LiveStatusContext);
  return <StatusPill state={statuses[userId] ?? "off_the_clock"} />;
}
