"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactElement } from "react";
import { useLiveStatuses } from "@/components/timer/live-status";
import { useElapsedMs } from "@/components/ui/use-elapsed";
import { Avatar } from "@/components/ui/avatar";
import { formatDuration } from "@/lib/goals/format";
import { liveSeconds, rankRows } from "@/lib/weeks/live";
import type { LeaderboardRow } from "@/lib/weeks/queries";

interface LiveLeaderboardProps {
  rows: LeaderboardRow[];
  currentUserId: string;
  /** Changes every time the server loads the board, restarting the live count. */
  loadKey: string;
  /** Marks rank 1 as champion (a finished week). */
  showsChampion: boolean;
  emptyMessage: string;
}

/**
 * The ranked list. Running sessions add time once a minute and the list re-ranks; when
 * a member starts or stops (their live status changes), the board reloads from the server.
 */
export function LiveLeaderboard({
  rows,
  currentUserId,
  loadKey,
  showsChampion,
  emptyMessage,
}: LiveLeaderboardProps): ReactElement {
  const isTicking = rows.some((row) => row.secondsLeft !== null && row.secondsLeft > 0);
  const elapsedMs = useElapsedMs(loadKey, isTicking);
  const ranked = rankRows(rows.map((row) => ({ ...row, totalSeconds: liveSeconds(row, elapsedMs) })));
  const hasTime = ranked.some((row) => row.rank !== null);
  useRefreshOnStatusChange(rows.map((row) => row.userId));

  return (
    <>
      {hasTime ? null : <p className="text-sm text-zinc-600 dark:text-zinc-400">{emptyMessage}</p>}
      <ol className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {ranked.map((row) => (
          <li key={row.userId} className="flex items-center justify-between gap-3 p-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="w-8 shrink-0 text-sm font-medium tabular-nums text-zinc-500">
                {row.rank === null ? "–" : `#${row.rank}`}
              </span>
              <Avatar userId={row.userId} displayName={row.displayName} size="sm" />
              <span className="truncate">
                {row.userId === currentUserId ? `${row.displayName} (you)` : row.displayName}
                {showsChampion && row.rank === 1 ? (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                    Champion
                  </span>
                ) : null}
              </span>
            </div>
            <span className="shrink-0 font-mono text-sm tabular-nums">{formatDuration(row.totalSeconds)}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Reloads the page's server data when any of these users' live status changes. */
function useRefreshOnStatusChange(userIds: string[]): void {
  const router = useRouter();
  const statuses = useLiveStatuses();
  const statusKey = userIds.map((id) => `${id}:${statuses[id]?.state ?? ""}`).join(",");
  const lastKey = useRef(statusKey);

  useEffect(() => {
    if (statusKey === lastKey.current) {
      return;
    }
    lastKey.current = statusKey;
    router.refresh();
  }, [statusKey, router]);
}
