import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { GoalCard } from "@/components/goals/goal-card";
import { buttonClass } from "@/components/ui/button-styles";
import { requireProfile } from "@/lib/auth/session";
import { listMyGoals } from "@/lib/goals/queries";
import { sharingLabel } from "@/lib/goals/sharing";
import { PageSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Goals · LockdIn" };

export default function GoalsPage(): ReactElement {
  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Goals</h1>
        <Link href="/goals/new" className={buttonClass("primary", "sm")}>
          New goal
        </Link>
      </header>
      <Suspense fallback={<PageSkeleton layout="list" />}>
        <GoalList />
      </Suspense>
    </>
  );
}

async function GoalList(): Promise<ReactElement> {
  const { user, profile } = await requireProfile();
  const goals = await listMyGoals(user.id);

  if (goals.length === 0) {
    return (
      <EmptyState
        title="No goals yet"
        body="Add what you're working toward, like an exam, a race, or a project. Then press Start whenever you work on it."
        action={{ href: "/goals/new", label: "New goal" }}
      />
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {goals.map((goal) => (
        <GoalCard
          key={goal.id}
          goal={goal}
          href={`/goals/${goal.id}`}
          subtitle={sharingLabel(goal)}
          projection={{ timezone: profile.timezone, subject: "you" }}
        />
      ))}
    </ul>
  );
}
