import type { ReactElement } from "react";

const STEPS = ["Profile", "First goal", "Groups and friends"] as const;

/** "Step 2 of 3" with a bar per step, above each onboarding screen. */
export function OnboardingSteps({ current }: { current: 1 | 2 | 3 }): ReactElement {
  return (
    <div className="mb-6 flex flex-col gap-2">
      <p className="text-sm text-zinc-500">
        Step {current} of {STEPS.length}
        <span className="sr-only">: {STEPS[current - 1]}</span>
      </p>
      <div aria-hidden="true" className="grid grid-cols-3 gap-1.5">
        {STEPS.map((step, index) => (
          <span
            key={step}
            className={`h-1.5 rounded-full ${index < current ? "bg-zinc-900 dark:bg-zinc-100" : "bg-zinc-200 dark:bg-zinc-800"}`}
          />
        ))}
      </div>
    </div>
  );
}
