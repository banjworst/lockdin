import Link from "next/link";
import type { ReactElement } from "react";
import { listGroupSessions } from "@/lib/sessions/queries";
import { SessionList } from "./session-list";

const RECENT_COUNT = 5;

interface GroupRecentSessionsProps {
  groupId: string;
  currentUserId: string;
  /** The viewer's timezone. */
  timezone: string;
}

/** The group's latest finished sessions, with a link to all of them. */
export async function GroupRecentSessions({ groupId, currentUserId, timezone }: GroupRecentSessionsProps): Promise<ReactElement> {
  const page = await listGroupSessions(groupId, null, RECENT_COUNT);
  return (
    <section aria-labelledby="recent-sessions-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="recent-sessions-heading" className="font-semibold">
          Recent sessions
        </h2>
        {page.next ? (
          <Link href={`/groups/${groupId}/sessions`} className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
            All sessions →
          </Link>
        ) : null}
      </div>
      <SessionList
        sessions={page.sessions.map((session) => ({
          ...session,
          personName: session.userId === currentUserId ? "You" : session.displayName,
          person: { userId: session.userId, displayName: session.displayName },
        }))}
        timezone={timezone}
        nowMs={page.loadedAtMs}
        emptyMessage="No sessions yet."
      />
    </section>
  );
}
