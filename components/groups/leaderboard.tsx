import Link from "next/link";
import type { ReactElement } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { formatDuration } from "@/lib/goals/format";
import { formatWeekRange, type WeeksAgo } from "@/lib/weeks/format";
import { getGroupLeaderboard, type LeaderboardRow } from "@/lib/weeks/queries";

export interface LeaderboardGoalOption {
  id: string;
  label: string;
}

interface LeaderboardProps {
  groupId: string;
  currentUserId: string;
  weeksAgo: WeeksAgo;
  /** Null shows all goals combined. */
  goalId: string | null;
  /** Goals to filter by (individual mode). Empty hides the filter. */
  goalOptions: LeaderboardGoalOption[];
}

/**
 * Weekly leaderboard (PRD 4.7): members ranked by time logged on the group's goals,
 * Monday to Sunday on the group's clock. This week or last, all goals or one.
 */
export async function Leaderboard({
  groupId,
  currentUserId,
  weeksAgo,
  goalId,
  goalOptions,
}: LeaderboardProps): Promise<ReactElement | null> {
  const [board, lastWeek] = await Promise.all([
    getGroupLeaderboard(groupId, weeksAgo, goalId),
    // This week's view names last week's champion, over all goals.
    weeksAgo === 0 ? getGroupLeaderboard(groupId, 1, null) : Promise.resolve(null),
  ]);
  if (!board) {
    return null;
  }
  const basePath = `/groups/${groupId}`;
  const hasTime = board.rows.some((row) => row.rank !== null);
  const lastWeekChampions = lastWeek ? champions(lastWeek.rows) : [];

  return (
    <section aria-labelledby="leaderboard-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="leaderboard-heading" className="font-semibold">
            Leaderboard
          </h2>
          <p className="text-sm text-zinc-500">
            {weeksAgo === 0 ? "This week" : "Last week"} · {formatWeekRange(board.firstDay, board.lastDay)}
          </p>
        </div>
        <nav aria-label="Leaderboard week" className="flex gap-3 text-sm">
          <WeekLink href={weekHref(basePath, 0, goalId)} isCurrent={weeksAgo === 0} label="This week" />
          <WeekLink href={weekHref(basePath, 1, goalId)} isCurrent={weeksAgo === 1} label="Last week" />
        </nav>
      </div>

      {goalOptions.length > 0 ? (
        <GoalFilter basePath={basePath} weeksAgo={weeksAgo} goalId={goalId} options={goalOptions} />
      ) : null}

      {lastWeekChampions.length > 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Last week&apos;s champion: {lastWeekChampions.map((row) => nameFor(row, currentUserId)).join(" and ")}
        </p>
      ) : null}

      {hasTime ? null : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {weeksAgo === 0 ? "No time logged this week yet." : "No time was logged that week."}
        </p>
      )}
      <ol className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {board.rows.map((row) => (
          <li key={row.userId} className="flex items-center justify-between gap-3 p-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="w-8 shrink-0 text-sm font-medium tabular-nums text-zinc-500">
                {row.rank === null ? "–" : `#${row.rank}`}
              </span>
              <span className="truncate">
                {nameFor(row, currentUserId)}
                {weeksAgo === 1 && row.rank === 1 ? (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                    Champion
                  </span>
                ) : null}
              </span>
            </div>
            <span className="shrink-0 font-mono text-sm tabular-nums">{formatDuration(row.totalSeconds)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function champions(rows: LeaderboardRow[]): LeaderboardRow[] {
  return rows.filter((row) => row.rank === 1);
}

function nameFor(row: LeaderboardRow, currentUserId: string): string {
  return row.userId === currentUserId ? `${row.displayName} (you)` : row.displayName;
}

function weekHref(basePath: string, weeksAgo: WeeksAgo, goalId: string | null): string {
  const params = new URLSearchParams();
  if (weeksAgo === 1) {
    params.set("week", "last");
  }
  if (goalId) {
    params.set("goal", goalId);
  }
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

function WeekLink({ href, isCurrent, label }: { href: string; isCurrent: boolean; label: string }): ReactElement {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={isCurrent ? "page" : undefined}
      className={
        isCurrent
          ? "font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-100"
          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
      }
    >
      {label}
    </Link>
  );
}

interface GoalFilterProps {
  basePath: string;
  weeksAgo: WeeksAgo;
  goalId: string | null;
  options: LeaderboardGoalOption[];
}

/** A plain GET form, so the filter works before any JavaScript loads. */
function GoalFilter({ basePath, weeksAgo, goalId, options }: GoalFilterProps): ReactElement {
  return (
    <form action={basePath} className="flex flex-wrap items-center gap-2 text-sm">
      {weeksAgo === 1 ? <input type="hidden" name="week" value="last" /> : null}
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-zinc-600 dark:text-zinc-400">Goal</span>
        <select
          name="goal"
          defaultValue={goalId ?? ""}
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
      <button type="submit" className={buttonClass("secondary", "sm")}>
        Show
      </button>
    </form>
  );
}
