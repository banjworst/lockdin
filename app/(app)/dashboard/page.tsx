import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { GoalCard } from "@/components/goals/goal-card";
import { WeeklyTotals } from "@/components/goals/weekly-totals";
import { buttonClass } from "@/components/ui/button-styles";
import { requireProfile } from "@/lib/auth/session";
import { listMyGoals } from "@/lib/goals/queries";
import { timezoneLabel } from "@/lib/timezones";

export const metadata: Metadata = { title: "Dashboard · LockdIn" };

export default function DashboardPage(): ReactElement {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <DashboardContent />
    </Suspense>
  );
}

/** This week's time and goals at a glance. */
async function DashboardContent(): Promise<ReactElement> {
  const { user, profile } = await requireProfile();
  const goals = await listMyGoals(user.id);

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">Hi, {profile.displayName}</h1>
        <p className="text-sm text-zinc-500">
          @{profile.username} · {timezoneLabel(profile.timezone)}
        </p>
      </header>
      <WeeklyTotals timezone={profile.timezone} />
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
          <p className="text-zinc-600 dark:text-zinc-400">
            Start by adding a goal, then share it with a{" "}
            <Link href="/groups" className="font-medium text-zinc-900 underline dark:text-zinc-100">
              group
            </Link>
            .
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {goals.map((goal) => (
              <GoalCard key={goal.id} goal={goal} href={`/goals/${goal.id}`} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
