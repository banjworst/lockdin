import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactElement } from "react";
import { GoalCard } from "@/components/goals/goal-card";
import { MuteToggle } from "@/components/notifications/mute-toggle";
import { ReportBlockMenu } from "@/components/reactions/report-block-menu";
import { OlderSessionsLink, SessionList } from "@/components/sessions/session-list";
import { LiveStatusPill, LiveStatusProvider } from "@/components/timer/live-status";
import { Avatar, AvatarProvider } from "@/components/ui/avatar";
import { InlineAction } from "@/components/ui/inline-action";
import { requireProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";
import { getFriend } from "@/lib/friends/queries";
import { isMuted } from "@/lib/notifications/queries";
import { listVisibleGoalsOf } from "@/lib/goals/queries";
import { readCursor, writeCursor } from "@/lib/sessions/format";
import { listUserSessions } from "@/lib/sessions/queries";
import { listStatuses } from "@/lib/timer/queries";
import { removeConnection } from "../actions";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Friend · LockdIn" };

export default function FriendPage({ params, searchParams }: PageProps<"/friends/[username]">): ReactElement {
  return (
    <Suspense fallback={<PageSkeleton layout="detail" />}>
      <FriendContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** A friend's live status, the goals they let you see, and those goals' sessions. */
async function FriendContent({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const [{ username }, query] = await Promise.all([params, searchParams]);
  const { user, profile } = await requireProfile();
  // Anyone who isn't an accepted friend gets the same 404 as a username that doesn't exist.
  const friend = await getFriend(decodeURIComponent(username));
  if (!friend) {
    notFound();
  }
  const before = readCursor(query.before);
  const [goals, page, statuses, avatars, muted] = await Promise.all([
    listVisibleGoalsOf(friend.userId),
    listUserSessions(friend.userId, before),
    listStatuses([friend.userId]),
    getAvatarUrls([friend.userId]),
    isMuted(user.id, friend.userId),
  ]);
  const basePath = `/friends/${friend.username}`;

  return (
    <AvatarProvider urls={avatars}>
      <LiveStatusProvider initial={statuses}>
        <Link href="/friends" className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
          ← Friends
        </Link>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Avatar userId={friend.userId} displayName={friend.displayName} size="lg" />
            <div>
              <h1 className="text-2xl font-semibold">{friend.displayName}</h1>
              <p className="text-sm text-zinc-500">@{friend.username}</p>
            </div>
            <LiveStatusPill userId={friend.userId} />
          </div>
          <InlineAction
            action={removeConnection}
            fields={{ connectionId: friend.connectionId }}
            label="Unfriend"
            pendingLabel="Removing…"
            tone="secondary"
            confirmLabel={`Unfriend ${friend.displayName}`}
          />
        </header>

        {before ? null : (
          <section aria-labelledby="goals-heading" className="flex flex-col gap-3">
            <h2 id="goals-heading" className="font-semibold">
              Goals
            </h2>
            {goals.length === 0 ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {friend.displayName} hasn&apos;t shared any goals with friends yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {goals.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} />
                ))}
              </ul>
            )}
          </section>
        )}

        <section aria-labelledby="sessions-heading" className="flex flex-col gap-3">
          <h2 id="sessions-heading" className="font-semibold">
            Sessions
          </h2>
          <SessionList
            sessions={page.sessions}
            timezone={profile.timezone}
            nowMs={page.loadedAtMs}
            emptyMessage={before ? "No older sessions." : "No sessions on these goals yet."}
          />
          <OlderSessionsLink href={page.next ? `${basePath}?before=${encodeURIComponent(writeCursor(page.next))}` : null} />
        </section>

        <MuteToggle userId={friend.userId} displayName={friend.displayName} isMuted={muted} />
        <ReportBlockMenu userId={friend.userId} displayName={friend.displayName} />
      </LiveStatusProvider>
    </AvatarProvider>
  );
}
