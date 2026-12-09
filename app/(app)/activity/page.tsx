import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { getActivityFeed } from "@/lib/activity/queries";
import { requireProfile } from "@/lib/auth/session";
import { readCursor, writeCursor } from "@/lib/sessions/format";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Activity · LockdIn" };

export default function ActivityPage({ searchParams }: PageProps<"/activity">): ReactElement {
  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">Activity</h1>
        <p className="text-sm text-zinc-500">Sessions from you, your groups, and your friends.</p>
      </header>
      <Suspense fallback={<PageSkeleton layout="list" />}>
        <ActivityContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ActivityContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const [query, { user, profile }] = await Promise.all([searchParams, requireProfile("/activity")]);
  const before = readCursor(query.before);
  const page = await getActivityFeed(user.id, { before });
  return (
    <ActivityFeed
      page={page}
      timezone={profile.timezone}
      olderHref={page.next ? `/activity?before=${encodeURIComponent(writeCursor(page.next))}` : null}
      emptyMessage={
        before
          ? "No older activity."
          : "Nothing here yet. Finished sessions from you, your groups, and your friends show up here."
      }
    />
  );
}
