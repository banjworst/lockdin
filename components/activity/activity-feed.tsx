import Link from "next/link";
import type { ReactElement } from "react";
import { ReactionBar } from "@/components/reactions/reaction-bar";
import { Avatar, AvatarProvider } from "@/components/ui/avatar";
import { feedTimeLabel } from "@/lib/activity/format";
import type { FeedItem, FeedPage } from "@/lib/activity/queries";
import { getAvatarUrls } from "@/lib/avatars/queries";
import { formatDuration } from "@/lib/goals/format";
import { EmptyState } from "@/components/ui/empty-state";

interface ActivityFeedProps {
  page: FeedPage;
  /** The viewer's timezone, for "Yesterday" and dates. */
  timezone: string;
  /** Link to the next page, or null on the last. */
  olderHref: string | null;
  emptyMessage: string;
}

/** Finished sessions as a feed: who, what, when, any proof photo, and cheers (PRD 4.2, 4.9). */
export async function ActivityFeed({ page, timezone, olderHref, emptyMessage }: ActivityFeedProps): Promise<ReactElement> {
  if (page.items.length === 0) {
    return <EmptyState body={emptyMessage} />;
  }
  const avatars = await getAvatarUrls(page.items.map((item) => item.userId));
  return (
    <AvatarProvider urls={avatars}>
      <ol aria-label="Activity" className="flex flex-col gap-3">
        {page.items.map((item) => (
          <FeedEntry key={item.sessionId} item={item} timezone={timezone} nowMs={page.loadedAtMs} />
        ))}
      </ol>
      {olderHref ? (
        <Link href={olderHref} className="self-start text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
          Older activity →
        </Link>
      ) : null}
    </AvatarProvider>
  );
}

function FeedEntry({ item, timezone, nowMs }: { item: FeedItem; timezone: string; nowMs: number }): ReactElement {
  const who = item.isMine ? "You" : item.displayName;
  return (
    <li className="flex gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <Avatar userId={item.userId} displayName={item.displayName} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{who}</span>
            <span className="text-sm text-zinc-500">{feedTimeLabel(item.endedAt, timezone, nowMs)}</span>
          </p>
          <Link href={`/sessions/${item.sessionId}`} className="text-zinc-700 hover:underline dark:text-zinc-300">
            Logged <span className="font-mono tabular-nums">{formatDuration(item.durationSeconds)}</span> on{" "}
            <span className="font-medium">{item.goalTitle}</span>
            {item.groupName ? <span className="text-zinc-500"> · {item.groupName}</span> : null}
          </Link>
        </div>
        {item.photoUrl ? (
          <Link href={`/sessions/${item.sessionId}`} className="block">
            {/* A plain img: signed links change every load, so the image optimizer's cache wouldn't help. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.photoUrl}
              alt={`Proof-of-work photo from ${item.displayName}`}
              loading="lazy"
              className="max-h-72 w-full rounded-lg border border-zinc-200 object-cover dark:border-zinc-800"
            />
          </Link>
        ) : null}
        <ReactionBar sessionId={item.sessionId} summary={item.reactions} canReact={!item.isMine} />
      </div>
    </li>
  );
}
