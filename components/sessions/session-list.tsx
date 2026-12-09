import Link from "next/link";
import type { ReactElement } from "react";
import { Avatar } from "@/components/ui/avatar";
import { formatDuration } from "@/lib/goals/format";
import { formatTime, groupByDay } from "@/lib/sessions/format";
import type { SessionSummary } from "@/lib/sessions/queries";
import { EmptyState } from "@/components/ui/empty-state";

/** A session to list, with the person's name when the list mixes people (a group's history). */
export interface ListedSession extends SessionSummary {
  personName?: string;
  /** Whose session it is, for their photo; set along with personName. */
  person?: { userId: string; displayName: string };
}

interface SessionListProps {
  sessions: ListedSession[];
  /** The viewer's timezone: times and days are shown on their clock. */
  timezone: string;
  nowMs: number;
  emptyMessage: string;
}

/** Finished sessions grouped by day, newest first. Each opens its detail page. */
export function SessionList({ sessions, timezone, nowMs, emptyMessage }: SessionListProps): ReactElement {
  if (sessions.length === 0) {
    return <EmptyState body={emptyMessage} />;
  }
  return (
    <div className="flex flex-col gap-4">
      {groupByDay(sessions, timezone, nowMs).map((group) => (
        <section key={group.day} aria-label={group.label} className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-zinc-500">{group.label}</h3>
          <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {group.items.map((session) => (
              <li key={session.id}>
                <Link
                  href={`/sessions/${session.id}`}
                  className="flex items-center justify-between gap-3 p-3 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    {session.person ? (
                      <Avatar userId={session.person.userId} displayName={session.person.displayName} size="sm" />
                    ) : null}
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">
                        {session.personName ? <span className="font-medium">{session.personName} · </span> : null}
                        {session.goalTitle ?? "A group goal you left"}
                        {session.groupName ? <span className="text-zinc-500"> · {session.groupName}</span> : null}
                      </span>
                      <span className="text-sm text-zinc-500">
                        {formatTime(session.startedAt, timezone)} – {formatTime(session.endedAt, timezone)}
                        {session.endReason === "expired" ? " · ended at a check-in" : ""}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-sm tabular-nums">{formatDuration(session.durationSeconds)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** "Older sessions" link for the next page, or nothing on the last page. */
export function OlderSessionsLink({ href }: { href: string | null }): ReactElement | null {
  if (!href) {
    return null;
  }
  return (
    <Link href={href} className="self-start text-sm text-zinc-600 underline underline-offset-4 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
      Older sessions
    </Link>
  );
}
