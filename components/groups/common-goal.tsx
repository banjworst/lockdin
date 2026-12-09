import type { ReactElement } from "react";
import { deleteCommonGoal } from "@/app/(app)/groups/[id]/actions";
import { GoalCard } from "@/components/goals/goal-card";
import { InlineAction } from "@/components/ui/inline-action";
import { formatDuration } from "@/lib/goals/format";
import { getGroupCommonGoal } from "@/lib/goals/queries";
import { CommonGoalForm } from "./common-goal-form";

interface CommonGoalProps {
  groupId: string;
  isAdmin: boolean;
  /** The viewer's timezone, for the projected finish date. */
  timezone: string;
}

/** Common mode: the one goal the whole group works toward. Admins set and edit it. */
export async function CommonGoal({ groupId, isAdmin, timezone }: CommonGoalProps): Promise<ReactElement> {
  const goal = await getGroupCommonGoal(groupId);

  return (
    <section aria-labelledby="goals-heading" className="flex flex-col gap-3">
      <div>
        <h2 id="goals-heading" className="font-semibold">
          Common goal
        </h2>
        <p className="text-sm text-zinc-500">Everyone&apos;s time counts toward this goal.</p>
      </div>
      {goal ? (
        <ul>
          <GoalCard goal={goal} projection={{ timezone, subject: "group" }} />
        </ul>
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {isAdmin ? "Set the goal the group will work toward." : "An admin hasn't set the common goal yet."}
        </p>
      )}
      {isAdmin ? (
        <div className="flex flex-col items-start gap-3">
          <CommonGoalForm
            groupId={groupId}
            goal={goal ? { title: goal.title, targetHours: goal.targetHours, deadline: goal.deadline } : null}
          />
          {goal ? (
            <InlineAction
              action={deleteCommonGoal}
              fields={{ groupId, goalId: goal.id }}
              label="Remove common goal"
              confirmLabel={
                goal.loggedSeconds > 0
                  ? `Remove for everyone, with the ${formatDuration(goal.loggedSeconds)} the group logged`
                  : "Remove for everyone"
              }
              pendingLabel="Removing…"
              tone="danger"
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
