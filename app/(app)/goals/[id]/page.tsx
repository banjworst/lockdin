import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactElement } from "react";
import { GoalForm } from "@/components/goals/goal-form";
import { ProgressBar } from "@/components/goals/progress-bar";
import { ProjectedFinish } from "@/components/goals/projected-finish";
import { InlineAction } from "@/components/ui/inline-action";
import { requireProfile } from "@/lib/auth/session";
import { formatDuration } from "@/lib/goals/format";
import { getMyGoal } from "@/lib/goals/queries";
import { listMyGroups } from "@/lib/groups/queries";
import { isUuid } from "@/lib/validation/shared";
import { deleteGoal } from "../actions";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Edit goal · LockdIn" };

export default function GoalPage({ params }: PageProps<"/goals/[id]">): ReactElement {
  return (
    <div className="flex w-full max-w-md flex-col gap-6">
      <Link href="/goals" className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
        ← All goals
      </Link>
      <Suspense fallback={<PageSkeleton layout="detail" />}>
        <GoalEditor params={params} />
      </Suspense>
    </div>
  );
}

async function GoalEditor({ params }: { params: Promise<{ id: string }> }): Promise<ReactElement> {
  const { id } = await params;
  const { user, profile } = await requireProfile();
  // Only the owner edits a goal; anyone else gets the same 404 as a missing goal.
  const [goal, groups] = await Promise.all([
    isUuid(id) ? getMyGoal(id, user.id) : Promise.resolve(null),
    listMyGroups(user.id),
  ]);
  if (!goal) {
    notFound();
  }

  return (
    <>
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">{goal.title}</h1>
        <ProgressBar goalId={goal.id} loggedSeconds={goal.loggedSeconds} targetHours={goal.targetHours} />
        {goal.pace ? (
          <ProjectedFinish
            goalId={goal.id}
            loggedSeconds={goal.loggedSeconds}
            targetHours={goal.targetHours}
            deadline={goal.deadline}
            pace={goal.pace}
            timezone={profile.timezone}
            subject="you"
          />
        ) : null}
      </header>
      <GoalForm
        groups={groups.map((group) => ({ id: group.id, name: group.name, goalMode: group.goalMode }))}
        goal={{
          id: goal.id,
          title: goal.title,
          targetHours: goal.targetHours,
          deadline: goal.deadline,
          visibility: goal.visibility,
          groupIds: goal.sharedGroups.map((group) => group.id),
        }}
      />
      <div className="border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <InlineAction
          action={deleteGoal}
          fields={{ goalId: goal.id }}
          label="Delete goal"
          confirmLabel={
            goal.loggedSeconds > 0
              ? `Delete permanently, with its ${formatDuration(goal.loggedSeconds)} logged`
              : "Delete permanently"
          }
          pendingLabel="Deleting…"
          tone="danger"
        />
      </div>
    </>
  );
}
