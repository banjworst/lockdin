import Link from "next/link";
import type { ReactElement } from "react";
import type { WeeksAgo } from "@/lib/weeks/format";

/** Home's link to the weekly recap, on Sunday (this week so far) and Monday (last week). */
export function RecapBanner({ weeksAgo }: { weeksAgo: WeeksAgo | null }): ReactElement | null {
  if (weeksAgo === null) {
    return null;
  }
  return (
    <Link
      href={weeksAgo === 0 ? "/recap?week=0" : "/recap"}
      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-4 py-3 text-sm hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
    >
      <span>
        <span className="font-semibold">{weeksAgo === 0 ? "Your week so far" : "Your week in review"}</span>
        <span className="text-zinc-500"> · hours, goals, groups and streak</span>
      </span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}
