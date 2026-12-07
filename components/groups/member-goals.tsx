import type { ReactElement } from "react";
import { GoalCard } from "@/components/goals/goal-card";
import type { GroupMember } from "@/lib/groups/queries";
import { listGroupGoals, type GroupGoal } from "@/lib/goals/queries";
import { Avatar } from "@/components/ui/avatar";

interface MemberGoalsProps {
  groupId: string;
  members: GroupMember[];
  currentUserId: string;
}

/** Individual mode: each member's own goals, listed under their name. */
export async function MemberGoals({ groupId, members, currentUserId }: MemberGoalsProps): Promise<ReactElement> {
  const goals = await listGroupGoals(groupId, currentUserId);
  const goalsByOwner = new Map<string, GroupGoal[]>();
  for (const goal of goals) {
    goalsByOwner.set(goal.ownerId, [...(goalsByOwner.get(goal.ownerId) ?? []), goal]);
  }
  const membersWithGoals = members.filter((member) => goalsByOwner.has(member.userId));

  return (
    <section aria-labelledby="goals-heading" className="flex flex-col gap-3">
      <div>
        <h2 id="goals-heading" className="font-semibold">
          Members&apos; goals
        </h2>
        <p className="text-sm text-zinc-500">Each person works toward their own goals.</p>
      </div>
      {membersWithGoals.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No one has shared a goal here yet. Share one from your Goals page.
        </p>
      ) : (
        membersWithGoals.map((member) => (
          <div key={member.userId} className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <Avatar userId={member.userId} displayName={member.displayName} size="sm" />
              {member.userId === currentUserId ? "You" : member.displayName}
            </h3>
            <ul className="flex flex-col gap-3">
              {(goalsByOwner.get(member.userId) ?? []).map((goal) => (
                <GoalCard key={goal.id} goal={goal} href={goal.isMine ? `/goals/${goal.id}` : undefined} />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
