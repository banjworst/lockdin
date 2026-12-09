import Link from "next/link";
import type { ReactElement } from "react";
import { getActivityFeed } from "@/lib/activity/queries";
import { ActivityFeed } from "./activity-feed";

const RECENT_COUNT = 5;

interface GroupActivityProps {
  groupId: string;
  viewerId: string;
  /** The viewer's timezone. */
  timezone: string;
}

/** The group's latest sessions as a feed, with photos and cheers, and a link to all of them. */
export async function GroupActivity({ groupId, viewerId, timezone }: GroupActivityProps): Promise<ReactElement> {
  const page = await getActivityFeed(viewerId, { groupId, pageSize: RECENT_COUNT });
  return (
    <section aria-labelledby="group-activity-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="group-activity-heading" className="font-semibold">
          Activity
        </h2>
        {page.next ? (
          <Link href={`/groups/${groupId}/sessions`} className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
            All sessions →
          </Link>
        ) : null}
      </div>
      <ActivityFeed
        page={page}
        timezone={timezone}
        olderHref={null}
        emptyMessage="No sessions yet. When someone finishes one, it shows up here."
      />
    </section>
  );
}
