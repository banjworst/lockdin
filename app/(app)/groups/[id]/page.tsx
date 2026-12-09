import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactElement } from "react";
import { AdminTools } from "@/components/groups/admin-tools";
import { EditGroupForm } from "@/components/groups/edit-group-form";
import { CommonGoal } from "@/components/groups/common-goal";
import { Leaderboard, type LeaderboardGoalOption } from "@/components/groups/leaderboard";
import { MemberGoals } from "@/components/groups/member-goals";
import { MemberList } from "@/components/groups/member-list";
import { GroupActivity } from "@/components/activity/group-activity";
import { LiveStatusProvider } from "@/components/timer/live-status";
import { AvatarProvider } from "@/components/ui/avatar";
import { InlineAction } from "@/components/ui/inline-action";
import { requireProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";
import { listGroupGoals } from "@/lib/goals/queries";
import { MAX_GROUP_MEMBERS } from "@/lib/groups/constants";
import { leaveOutcome, type LeaveOutcome } from "@/lib/groups/leave-outcome";
import { getGroupDetail, type AdminHandoffNotice } from "@/lib/groups/queries";
import { listStatuses } from "@/lib/timer/queries";
import { timezoneLabel } from "@/lib/timezones";
import { isUuid } from "@/lib/validation/shared";
import { readWeeksAgo } from "@/lib/weeks/format";
import { deleteGroup, dismissAdminNotice, leaveGroup } from "./actions";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Group · LockdIn" };

export default function GroupPage({ params, searchParams }: PageProps<"/groups/[id]">): ReactElement {
  return (
    <>
      <Link href="/groups" className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
        ← All groups
      </Link>
      {/* The URL's id is only known per request, so this renders behind a boundary. */}
      <Suspense fallback={<PageSkeleton layout="detail" />}>
        <GroupContent params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

type SearchParams = Record<string, string | string[] | undefined>;

async function GroupContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}): Promise<ReactElement> {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { user, profile } = await requireProfile();
  // Non-members get the same 404 as a group that does not exist, so nothing leaks.
  const group = isUuid(id) ? await getGroupDetail(id, user.id) : null;
  if (!group) {
    notFound();
  }
  const isAdmin = group.myRole === "admin";
  const memberIds = group.members.map((member) => member.userId);
  const [statuses, goalOptions, avatars] = await Promise.all([
    listStatuses(memberIds),
    group.goalMode === "individual" ? listGoalOptions(group.id, user.id) : Promise.resolve([]),
    getAvatarUrls(memberIds),
  ]);
  // Only a goal this group shows can filter its leaderboard; anything else shows all goals.
  const goalId = goalOptions.find((option) => option.id === query.goal)?.id ?? null;

  return (
    <AvatarProvider urls={avatars}>
      {group.adminNotice ? <AdminNoticeBanner groupId={group.id} notice={group.adminNotice} /> : null}
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{group.name}</h1>
        {group.description ? <p className="text-zinc-600 dark:text-zinc-400">{group.description}</p> : null}
        <p className="text-sm text-zinc-500">
          {group.members.length}/{MAX_GROUP_MEMBERS} members · Weeks reset Monday at midnight,{" "}
          {timezoneLabel(group.timezone)}
        </p>
      </header>
      {isAdmin ? (
        <EditGroupForm
          group={{
            id: group.id,
            name: group.name,
            description: group.description,
            timezone: group.timezone,
            goalMode: group.goalMode,
          }}
        />
      ) : null}

      {/* Leaderboard first: it's the main reason to open a group. It reloads when a member
          starts or stops, so it shares the live statuses with the member list. */}
      <LiveStatusProvider initial={statuses}>
        <Leaderboard
          groupId={group.id}
          currentUserId={user.id}
          weeksAgo={readWeeksAgo(query.week)}
          goalId={goalId}
          goalOptions={goalOptions}
        />

        <section aria-labelledby="members-heading" className="flex flex-col gap-3">
          <MemberList groupId={group.id} members={group.members} currentUserId={user.id} isAdmin={isAdmin} />
        </section>
      </LiveStatusProvider>

      {group.goalMode === "common" ? (
        <CommonGoal groupId={group.id} isAdmin={isAdmin} timezone={profile.timezone} />
      ) : (
        <MemberGoals groupId={group.id} members={group.members} currentUserId={user.id} />
      )}

      <GroupActivity groupId={group.id} viewerId={user.id} timezone={profile.timezone} />

      {isAdmin ? <AdminTools groupId={group.id} memberCount={group.members.length} /> : null}

      <section className="flex flex-wrap gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <InlineAction
          action={leaveGroup}
          fields={{ groupId: group.id }}
          label="Leave group"
          confirmLabel={leaveConfirmLabel(leaveOutcome(group.members, user.id))}
          pendingLabel="Leaving…"
          tone="danger"
        />
        {isAdmin ? (
          <InlineAction
            action={deleteGroup}
            fields={{ groupId: group.id }}
            label="Delete group"
            confirmLabel="Delete for everyone"
            pendingLabel="Deleting…"
            tone="danger"
          />
        ) : null}
      </section>
    </AvatarProvider>
  );
}

/** Goals shared to an individual-mode group, labeled with their owner, for the leaderboard filter. */
async function listGoalOptions(groupId: string, userId: string): Promise<LeaderboardGoalOption[]> {
  const goals = await listGroupGoals(groupId, userId);
  return goals.map((goal) => ({ id: goal.id, label: `${goal.title} · ${goal.isMine ? "You" : goal.ownerName}` }));
}

function leaveConfirmLabel(outcome: LeaveOutcome): string {
  switch (outcome.kind) {
    case "deletes-group":
      return "Leave (you're the last member, so the group is deleted)";
    case "hands-off":
      return `Leave (${outcome.nextAdminName} becomes admin)`;
    case "simple":
      return "Leave";
  }
}

function AdminNoticeBanner({ groupId, notice }: { groupId: string; notice: AdminHandoffNotice }): ReactElement {
  const reason = notice.fromName ? `${notice.fromName} left the group` : "The previous admin deleted their account";
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <p>
        <span className="font-medium">You&apos;re now an admin of this group.</span> {reason}, and you were the
        longest-standing member.
      </p>
      <InlineAction action={dismissAdminNotice} fields={{ groupId }} label="Got it" pendingLabel="…" />
    </div>
  );
}
