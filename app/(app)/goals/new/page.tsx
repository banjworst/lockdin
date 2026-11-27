import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { GoalForm } from "@/components/goals/goal-form";
import { requireProfile } from "@/lib/auth/session";
import { listMyGroups } from "@/lib/groups/queries";

export const metadata: Metadata = { title: "New goal · LockdIn" };

export default function NewGoalPage(): ReactElement {
  return (
    <div className="w-full max-w-md">
      <h1 className="mb-6 text-2xl font-semibold">New goal</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <NewGoalForm />
      </Suspense>
    </div>
  );
}

async function NewGoalForm(): Promise<ReactElement> {
  const { user } = await requireProfile();
  const groups = await listMyGroups(user.id);
  return <GoalForm groups={groups.map((group) => ({ id: group.id, name: group.name, goalMode: group.goalMode }))} />;
}
