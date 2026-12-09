import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { GoalCard } from "@/components/goals/goal-card";
import { StreakBadge } from "@/components/goals/streak-badge";
import { JoinBanner } from "@/components/notifications/join-banner";
import { RecapBanner } from "@/components/recap/recap-banner";
import { WeeklyTotals } from "@/components/goals/weekly-totals";
import { LiveStatusProvider } from "@/components/timer/live-status";
import { LockedInNow } from "@/components/timer/locked-in-now";
import { Avatar, AvatarProvider } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button-styles";
import { requireProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";
import { listMyGoals } from "@/lib/goals/queries";
import { getMyStreak, getMyWeeklyTargetHours } from "@/lib/progress/queries";
import { recapWeekToOfferNow } from "@/lib/recap/recap";
import { listPeopleWithVisibleStatus, listStatuses } from "@/lib/timer/queries";
import { timezoneLabel } from "@/lib/timezones";
import { PageSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Dashboard · LockdIn" };

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">): ReactElement {
  return (
    <Suspense fallback={<PageSkeleton layout="home" />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

/** Who's locked in now, this week's time and goals at a glance. */
async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const [{ user, profile }, query] = await Promise.all([requireProfile(), searchParams]);
  const [goals, people, streak, weeklyTargetHours] = await Promise.all([
    listMyGoals(user.id),
    listPeopleWithVisibleStatus(),
    getMyStreak(profile.timezone),
    getMyWeeklyTargetHours(user.id),
  ]);
  const peopleIds = people.map((person) => person.userId);
  const [statuses, avatars] = await Promise.all([listStatuses(peopleIds), getAvatarUrls([user.id, ...peopleIds])]);

  return (
    <AvatarProvider urls={avatars}>
      <JoinBanner username={typeof query.join === "string" ? query.join : undefined} />
      <header className="flex items-center gap-3">
        <Avatar userId={user.id} displayName={profile.displayName} />
        <div>
          <h1 className="text-2xl font-semibold">Hi, {profile.displayName}</h1>
          <p className="text-sm text-zinc-500">
            @{profile.username} · {timezoneLabel(profile.timezone)}
          </p>
        </div>
      </header>
      <StreakBadge streak={streak} />
      <RecapBanner weeksAgo={recapWeekToOfferNow(profile.timezone)} />
      {/* Hidden until you have a group mate or friend whose status you can see. */}
      {people.length > 0 ? (
        <LiveStatusProvider initial={statuses}>
          <LockedInNow people={people} />
        </LiveStatusProvider>
      ) : null}
      <WeeklyTotals timezone={profile.timezone} targetHours={weeklyTargetHours} />
      <section aria-labelledby="dashboard-goals" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h2 id="dashboard-goals" className="font-semibold">
            Your goals
          </h2>
          <Link href="/goals/new" className={buttonClass("secondary", "sm")}>
            New goal
          </Link>
        </div>
        {goals.length === 0 ? (
          <EmptyState
            title="Add your first goal"
            body="Name what you're working toward, then press Start in the timer above whenever you work on it. Share it with a group to see each other's hours."
            action={{ href: "/goals/new", label: "New goal" }}
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                href={`/goals/${goal.id}`}
                projection={{ timezone: profile.timezone, subject: "you" }}
              />
            ))}
          </ul>
        )}
      </section>
    </AvatarProvider>
  );
}
