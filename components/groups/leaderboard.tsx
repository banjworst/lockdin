import Link from "next/link";
import type { ReactElement } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { formatWeekRange, weekLabel, type WeeksAgo } from "@/lib/weeks/format";
import { getGroupLeaderboard, type LeaderboardRow } from "@/lib/weeks/queries";
import { LiveLeaderboard } from "./live-leaderboard";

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
 * Monday to Sunday on the group's clock, running sessions included. Any week back to the
 * group's creation; all goals or one. The champion follows the goal filter.
 */
export async function Leaderboard({
  groupId,
  currentUserId,
  weeksAgo: requestedWeeksAgo,
  goalId,
  goalOptions,
}: LeaderboardProps): Promise<ReactElement | null> {
  const loaded = await getGroupLeaderboard(groupId, requestedWeeksAgo, goalId);
  if (!loaded) {
    return null;
  }
  // A week from before the group existed shows its first week instead.
  const weeksAgo = Math.min(requestedWeeksAgo, loaded.weeksOfHistory);
  const [board, lastWeek] = await Promise.all([
    weeksAgo === requestedWeeksAgo ? loaded : getGroupLeaderboard(groupId, weeksAgo, goalId),
    // This week's view names last week's champion for the same filter.
    weeksAgo === 0 && loaded.weeksOfHistory > 0 ? getGroupLeaderboard(groupId, 1, goalId) : Promise.resolve(null),
  ]);
  if (!board) {
    return null;
  }
  const basePath = `/groups/${groupId}`;
  const lastWeekChampions = lastWeek ? champions(lastWeek.rows) : [];
  const isOldest = weeksAgo >= board.weeksOfHistory;

  return (
    <section aria-labelledby="leaderboard-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="leaderboard-heading" className="font-semibold">
            Leaderboard
          </h2>
          <p className="text-sm text-zinc-500">
            {weekLabel(weeksAgo)} · {formatWeekRange(board.firstDay, board.lastDay)}
          </p>
        </div>
        <nav aria-label="Leaderboard week" className="flex gap-3 text-sm">
          <WeekLink href={isOldest ? null : weekHref(basePath, weeksAgo + 1, goalId)} label="← Older" />
          <WeekLink href={weeksAgo === 0 ? null : weekHref(basePath, weeksAgo - 1, goalId)} label="Newer →" />
          {weeksAgo > 1 ? <WeekLink href={weekHref(basePath, 0, goalId)} label="This week" /> : null}
        </nav>
      </div>

      {goalOptions.length > 0 ? (
        <GoalFilter basePath={basePath} weeksAgo={weeksAgo} goalId={goalId} options={goalOptions} />
      ) : null}

      {lastWeekChampions.length > 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Last week&apos;s champion{goalId ? " for this goal" : ""}:{" "}
          {lastWeekChampions.map((row) => nameFor(row, currentUserId)).join(" and ")}
        </p>
      ) : null}

      <LiveLeaderboard
        rows={board.rows}
        currentUserId={currentUserId}
        loadKey={String(board.loadedAtMs)}
        showsChampion={weeksAgo > 0}
        emptyMessage={weeksAgo === 0 ? "No time logged this week yet." : "No time was logged that week."}
      />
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
  if (weeksAgo > 0) {
    params.set("week", String(weeksAgo));
  }
  if (goalId) {
    params.set("goal", goalId);
  }
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

/** A week link, or plain grey text when there is nowhere to go (null href). */
function WeekLink({ href, label }: { href: string | null; label: string }): ReactElement {
  if (href === null) {
    return <span className="text-zinc-300 dark:text-zinc-700">{label}</span>;
  }
  return (
    <Link href={href} scroll={false} className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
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
      {weeksAgo > 0 ? <input type="hidden" name="week" value={weeksAgo} /> : null}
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
