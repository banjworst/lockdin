import type { Metadata } from "next";
import { PeopleTabs } from "@/components/layout/people-tabs";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { AddFriendForm } from "@/components/friends/add-friend-form";
import { LiveStatusPill, LiveStatusProvider } from "@/components/timer/live-status";
import { Avatar, AvatarProvider } from "@/components/ui/avatar";
import { InlineAction } from "@/components/ui/inline-action";
import { requireProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";
import { listMyConnections, type Connection } from "@/lib/friends/queries";
import { listStatuses } from "@/lib/timer/queries";
import { acceptFriendRequest, removeConnection } from "./actions";
import { PageSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Friends · LockdIn" };

export default function FriendsPage(): ReactElement {
  return (
    <>
      <PeopleTabs current="friends" />
      <header>
        <h1 className="text-2xl font-semibold">Friends</h1>
        <p className="text-sm text-zinc-500">
          Friends see your live status and the goals you mark Friends, with their sessions.
        </p>
      </header>
      <AddFriendForm />
      <Suspense fallback={<PageSkeleton layout="list" />}>
        <FriendsOverview />
      </Suspense>
    </>
  );
}

async function FriendsOverview(): Promise<ReactElement> {
  await requireProfile("/friends");
  const { friends, incoming, outgoing } = await listMyConnections();
  const [statuses, avatars] = await Promise.all([
    listStatuses(friends.map((friend) => friend.userId)),
    getAvatarUrls([...incoming, ...friends, ...outgoing].map((connection) => connection.userId)),
  ]);

  return (
    <AvatarProvider urls={avatars}>
      {incoming.length > 0 ? (
        <section aria-labelledby="incoming-heading" className="flex flex-col gap-3">
          <h2 id="incoming-heading" className="font-semibold">
            Requests
          </h2>
          <ConnectionList>
            {incoming.map((request) => (
              <ConnectionRow key={request.connectionId} connection={request}>
                <InlineAction
                  action={acceptFriendRequest}
                  fields={{ connectionId: request.connectionId }}
                  label="Accept"
                  pendingLabel="Accepting…"
                  tone="primary"
                />
                <InlineAction
                  action={removeConnection}
                  fields={{ connectionId: request.connectionId }}
                  label="Decline"
                  pendingLabel="Declining…"
                />
              </ConnectionRow>
            ))}
          </ConnectionList>
        </section>
      ) : null}

      <section aria-labelledby="friends-heading" className="flex flex-col gap-3">
        <h2 id="friends-heading" className="font-semibold">
          Your friends
        </h2>
        {friends.length === 0 ? (
          <EmptyState
            title="No friends yet"
            body="Add someone by their username above. Once they accept, you'll see when each other is Locked In."
          />
        ) : (
          <LiveStatusProvider initial={statuses}>
            <ConnectionList>
              {friends.map((friend) => (
                <ConnectionRow key={friend.connectionId} connection={friend} href={`/friends/${friend.username}`}>
                  <LiveStatusPill userId={friend.userId} />
                </ConnectionRow>
              ))}
            </ConnectionList>
          </LiveStatusProvider>
        )}
      </section>

      {outgoing.length > 0 ? (
        <section aria-labelledby="outgoing-heading" className="flex flex-col gap-3">
          <h2 id="outgoing-heading" className="font-semibold">
            Sent
          </h2>
          <ConnectionList>
            {outgoing.map((request) => (
              <ConnectionRow key={request.connectionId} connection={request} note="Waiting for them to accept">
                <InlineAction
                  action={removeConnection}
                  fields={{ connectionId: request.connectionId }}
                  label="Cancel"
                  pendingLabel="Cancelling…"
                />
              </ConnectionRow>
            ))}
          </ConnectionList>
        </section>
      ) : null}
    </AvatarProvider>
  );
}

function ConnectionList({ children }: { children: ReactElement[] }): ReactElement {
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {children}
    </ul>
  );
}

interface ConnectionRowProps {
  connection: Connection;
  href?: string;
  note?: string;
  children: ReactElement | ReactElement[];
}

function ConnectionRow({ connection, href, note, children }: ConnectionRowProps): ReactElement {
  const shownName = connection.displayName ?? `@${connection.username}`;
  const name = (
    <>
      <Avatar userId={connection.userId} displayName={connection.displayName ?? connection.username} />
      <span>
        <span className="block font-medium">{shownName}</span>
        <span className="block text-sm text-zinc-500">{note ?? `@${connection.username}`}</span>
      </span>
    </>
  );
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-3">
      {href ? (
        <Link href={href} className="flex items-center gap-3 hover:underline">
          {name}
        </Link>
      ) : (
        <div className="flex items-center gap-3">{name}</div>
      )}
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}
