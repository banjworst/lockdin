import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { GoalForm } from "@/components/goals/goal-form";
import { OnboardingSteps } from "@/components/onboarding/onboarding-steps";
import { buttonClass } from "@/components/ui/button-styles";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireProfile } from "@/lib/auth/session";
import { listMyGroups } from "@/lib/groups/queries";

export const metadata: Metadata = { title: "Your first goal · LockdIn" };

/** Onboarding step 2: a first goal, so the timer has something to start. */
export default function WelcomeGoalPage(): ReactElement {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <OnboardingSteps current={2} />
        <h1 className="mb-2 text-xl font-semibold">What are you working toward?</h1>
        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
          An exam, a race, a project. Add a target in hours to see when you&apos;ll finish.
        </p>
        <Suspense fallback={<PageSkeleton layout="form" />}>
          <FirstGoalForm />
        </Suspense>
        <Link href="/welcome/together" className={`${buttonClass("quiet")} mt-6 block text-center`}>
          Skip for now
        </Link>
      </div>
    </main>
  );
}

async function FirstGoalForm(): Promise<ReactElement> {
  const { user } = await requireProfile("/welcome");
  const groups = await listMyGroups(user.id);
  return (
    <GoalForm
      after="welcome"
      groups={groups.map((group) => ({ id: group.id, name: group.name, goalMode: group.goalMode }))}
    />
  );
}
