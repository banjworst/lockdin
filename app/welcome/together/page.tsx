import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";
import { OnboardingSteps } from "@/components/onboarding/onboarding-steps";
import { buttonClass } from "@/components/ui/button-styles";

export const metadata: Metadata = { title: "Groups and friends · LockdIn" };

const CHOICES = [
  {
    href: "/groups/new",
    label: "Create a group",
    note: "Up to 25 people. See who's Locked In and rank everyone's hours each week.",
  },
  {
    href: "/friends",
    label: "Add a friend",
    note: "By username. Friends see when you're Locked In and the goals you share with them.",
  },
] as const;

/** Onboarding step 3: bring other people in, or go straight to Home. */
export default function WelcomeTogetherPage(): ReactElement {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <OnboardingSteps current={3} />
        <h1 className="mb-2 text-xl font-semibold">Work alongside others</h1>
        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
          Nobody sees anything about you until you share a group or connect. You can do this later from the Groups tab.
        </p>
        <ul className="flex flex-col gap-3">
          {CHOICES.map((choice) => (
            <li key={choice.href}>
              <Link
                href={choice.href}
                className="flex flex-col gap-1 rounded-xl border border-zinc-200 p-4 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                <span className="font-medium">{choice.label}</span>
                <span className="text-sm text-zinc-600 dark:text-zinc-400">{choice.note}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/dashboard" className={`${buttonClass("primary")} mt-6 w-full`}>
          Go to Home
        </Link>
      </div>
    </main>
  );
}
