import type { Metadata } from "next";
import { PeopleTabs } from "@/components/layout/people-tabs";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { InlineAction } from "@/components/ui/inline-action";
import { requireProfile } from "@/lib/auth/session";
import { MAX_GROUP_MEMBERS } from "@/lib/groups/constants";
import { listMyGroups, listMyInvites, type GroupSummary, type MyInvite } from "@/lib/groups/queries";
import { timezoneLabel } from "@/lib/timezones";
import { acceptInvite, declineInvite } from "./actions";
import { PageSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Groups · LockdIn" };

export default function GroupsPage(): ReactElement {
  return (
    <>
      <PeopleTabs current="groups" />
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Groups</h1>
        <Link href="/groups/new" className={buttonClass("primary", "sm")}>
          New group
        </Link>
      </header>
      <Suspense fallback={<PageSkeleton layout="list" />}>
        <GroupsOverview />
      </Suspense>
    </>
  );
}

async function GroupsOverview(): Promise<ReactElement> {
  const { user } = await requireProfile();
  const [invites, groups] = await Promise.all([listMyInvites(), listMyGroups(user.id)]);

  return (
    <>
      {invites.length > 0 ? (
        <section aria-labelledby="invites-heading" className="flex flex-col gap-3">
          <h2 id="invites-heading" className="font-semibold">
            Invites
          </h2>
          <ul className="flex flex-col gap-3">
            {invites.map((invite) => (
              <InviteCard key={invite.inviteId} invite={invite} />
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="groups-heading" className="flex flex-col gap-3">
        <h2 id="groups-heading" className="sr-only">
          Your groups
        </h2>
        {groups.length === 0 ? (
          <EmptyState
            title="You're not in any groups yet"
            body="A group shows who's Locked In right now and ranks everyone's hours each week, for up to 25 people. Create one, or ask a friend to invite you."
            action={{ href: "/groups/new", label: "New group" }}
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {groups.map((group) => (
              <GroupCard key={group.id} group={group} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function InviteCard({ invite }: { invite: MyInvite }): ReactElement {
  const fields = { inviteId: invite.inviteId };
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <p>
        <span className="font-medium">{invite.inviterName}</span> invited you to{" "}
        <span className="font-medium">{invite.groupName}</span>
        <span className="text-sm text-zinc-500">
          {" "}
          · {invite.memberCount}/{MAX_GROUP_MEMBERS} members
        </span>
      </p>
      <div className="flex gap-2">
        <InlineAction action={acceptInvite} fields={fields} label="Accept" pendingLabel="Joining…" tone="primary" />
        <InlineAction action={declineInvite} fields={fields} label="Decline" pendingLabel="Declining…" />
      </div>
    </li>
  );
}

function GroupCard({ group }: { group: GroupSummary }): ReactElement {
  return (
    <li>
      <Link
        href={`/groups/${group.id}`}
        className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 p-4 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
      >
        <div>
          <p className="font-medium">{group.name}</p>
          <p className="text-sm text-zinc-500">
            {group.memberCount}/{MAX_GROUP_MEMBERS} members · {timezoneLabel(group.timezone)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 text-xs">
          {group.myRole === "admin" ? (
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">Admin</span>
          ) : null}
          {group.hasAdminNotice ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              New: you are admin
            </span>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
