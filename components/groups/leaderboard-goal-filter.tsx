"use client";

import { useRouter } from "next/navigation";
import type { ChangeEvent, ReactElement } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import type { WeeksAgo } from "@/lib/weeks/format";

export interface LeaderboardGoalOption {
  id: string;
  label: string;
}

interface LeaderboardGoalFilterProps {
  basePath: string;
  weeksAgo: WeeksAgo;
  goalId: string | null;
  options: LeaderboardGoalOption[];
}

/**
 * Filters the leaderboard by goal as soon as one is picked, keeping the scroll position.
 * Without JavaScript it is a plain GET form with a Show button.
 */
export function LeaderboardGoalFilter({ basePath, weeksAgo, goalId, options }: LeaderboardGoalFilterProps): ReactElement {
  const router = useRouter();

  function handleChange(event: ChangeEvent<HTMLSelectElement>): void {
    const params = new URLSearchParams();
    if (weeksAgo > 0) {
      params.set("week", String(weeksAgo));
    }
    if (event.target.value) {
      params.set("goal", event.target.value);
    }
    const query = params.toString();
    router.replace(query ? `${basePath}?${query}` : basePath, { scroll: false });
  }

  return (
    <form action={basePath} className="flex flex-wrap items-center gap-2 text-sm">
      {weeksAgo > 0 ? <input type="hidden" name="week" value={weeksAgo} /> : null}
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-zinc-600 dark:text-zinc-400">Goal</span>
        <select
          name="goal"
          // Uncontrolled so the pick shows at once; the key resyncs it if the URL changes elsewhere.
          key={goalId ?? ""}
          defaultValue={goalId ?? ""}
          onChange={handleChange}
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="">All goals</option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <noscript>
        <button type="submit" className={buttonClass("secondary", "sm")}>
          Show
        </button>
      </noscript>
    </form>
  );
}
