import type { ReactElement } from "react";
import { GoalCard } from "@/components/goals/goal-card";
import { listGroupGoals } from "@/lib/goals/queries";

interface GroupGoalsProps {
  groupId: string;
  currentUserId: string;
}

/** Goals members have shared to this group. Private goals never appear here. */
export async function GroupGoals({ groupId, currentUserId }: GroupGoalsProps): Promise<ReactElement> {
  const goals = await listGroupGoals(groupId, currentUserId);

  return (
    <section aria-labelledby="goals-heading" className="flex flex-col gap-3">
      <h2 id="goals-heading" className="font-semibold">
        Goals
      </h2>
      {goals.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No one has shared a goal here yet. Share one from your Goals page.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {goals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              href={goal.isMine ? `/goals/${goal.id}` : undefined}
              subtitle={goal.isMine ? "You" : goal.ownerName}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
