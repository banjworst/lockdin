import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement, type ReactNode } from "react";
import { ProjectionLine } from "@/components/goals/projected-finish";
import { RecapCarousel } from "@/components/recap/recap-carousel";
import { buttonClass } from "@/components/ui/button-styles";
import { requireProfile } from "@/lib/auth/session";
import { formatDuration, formatPercent, progressPercent } from "@/lib/goals/format";
import { joinNames, readRecapWeek, type RecapChange } from "@/lib/recap/recap";
import { getWeeklyRecap, type WeeklyRecap } from "@/lib/recap/queries";
import { formatWeekRange } from "@/lib/weeks/format";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Weekly recap · LockdIn" };

export default function RecapPage({ searchParams }: PageProps<"/recap">): ReactElement {
  return (
    <div className="fixed inset-0 z-50 flex flex-col gap-4 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:bg-zinc-950">
      <div className="mx-auto flex w-full max-w-lg min-h-0 flex-1 flex-col gap-4">
        <Suspense fallback={<PageSkeleton layout="detail" />}>
          <RecapContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function RecapContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const [{ user, profile }, query] = await Promise.all([requireProfile("/recap"), searchParams]);
  const recap = await getWeeklyRecap(user.id, profile.timezone, readRecapWeek(query.week));
  const range = formatWeekRange(recap.firstDay, recap.lastDay);

  const cards: ReactNode[] = [
    <TotalCard key="total" recap={recap} />,
    <GoalsCard key="goals" recap={recap} />,
  ];
  if (recap.champions.length > 0) {
    cards.push(<ChampionsCard key="champions" recap={recap} />);
  }
  cards.push(<StreakCard key="streak" recap={recap} />);
  if (recap.finishes.length > 0) {
    cards.push(<FinishCard key="finish" recap={recap} />);
  }
  cards.push(
    <div key="next" className="flex flex-col items-start gap-4">
      <CardTitle>Next week starts Monday</CardTitle>
      <p className="text-zinc-600 dark:text-zinc-400">Every session counts toward your goals and your groups.</p>
      <Link href="/dashboard" className={buttonClass("primary")}>
        Back to Home
      </Link>
    </div>,
  );

  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{recap.weeksAgo === 0 ? "Your week so far" : "Your week in review"}</h1>
          <p className="text-sm text-zinc-500">{range}</p>
        </div>
        <Link href="/dashboard" className={buttonClass("quiet")}>
          Close
        </Link>
      </header>
      <RecapCarousel>{cards}</RecapCarousel>
    </>
  );
}

function CardTitle({ children }: { children: ReactNode }): ReactElement {
  return <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">{children}</h2>;
}

function changeText(change: RecapChange): string {
  switch (change.kind) {
    case "first":
      return "Nothing logged the week before.";
    case "same":
      return "The same as the week before.";
    case "up":
      return `${formatDuration(change.seconds)} more than the week before.`;
    case "down":
      return `${formatDuration(change.seconds)} less than the week before.`;
  }
}

function TotalCard({ recap }: { recap: WeeklyRecap }): ReactElement {
  const percent = progressPercent(recap.totalSeconds, recap.targetSeconds);
  return (
    <>
      <CardTitle>Time logged</CardTitle>
      <p data-testid="recap-total" className="text-6xl font-semibold tabular-nums">
        {formatDuration(recap.totalSeconds)}
      </p>
      <p className="text-zinc-600 dark:text-zinc-400">{changeText(recap.change)}</p>
      {recap.targetSeconds !== null && percent !== null ? (
        <p className={percent >= 100 ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-zinc-600 dark:text-zinc-400"}>
          {percent >= 100
            ? `You reached your ${formatDuration(recap.targetSeconds)} weekly target.`
            : `${formatPercent(percent, recap.totalSeconds)} of your ${formatDuration(recap.targetSeconds)} weekly target.`}
        </p>
      ) : null}
    </>
  );
}

function GoalsCard({ recap }: { recap: WeeklyRecap }): ReactElement {
  return (
    <>
      <CardTitle>Goals you moved forward</CardTitle>
      {recap.goals.length === 0 ? (
        <p className="text-zinc-600 dark:text-zinc-400">No time logged on any goal this week.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {recap.goals.map((goal) => (
            <li key={goal.goalId} className="flex items-baseline justify-between gap-3 text-lg">
              <span className="min-w-0 truncate">
                {goal.title}
                {goal.groupName ? <span className="text-sm text-zinc-500"> · {goal.groupName}</span> : null}
              </span>
              <span className="font-semibold tabular-nums">{formatDuration(goal.seconds)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ChampionsCard({ recap }: { recap: WeeklyRecap }): ReactElement {
  return (
    <>
      <CardTitle>Top of each group</CardTitle>
      <ul className="flex flex-col gap-3">
        {recap.champions.map((champion) => (
          <li key={champion.groupId} className="flex flex-col">
            <span className="text-sm text-zinc-500">{champion.groupName}</span>
            <span className="text-lg font-semibold">
              {champion.names.length === 0
                ? "No time logged"
                : champion.youWon
                  ? champion.tiedWith.length === 0
                    ? "You were first"
                    : `You tied for first with ${joinNames(champion.tiedWith)}`
                  : joinNames(champion.names)}
            </span>
            {!champion.youWon && champion.yourRank !== null ? (
              <span className="text-sm text-zinc-500">You were #{champion.yourRank}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function StreakCard({ recap }: { recap: WeeklyRecap }): ReactElement {
  const { current, best } = recap.streak;
  const days = (count: number): string => `${count} ${count === 1 ? "day" : "days"}`;
  return (
    <>
      <CardTitle>Streak</CardTitle>
      <p className="text-6xl font-semibold tabular-nums">{days(current)}</p>
      <p className="text-zinc-600 dark:text-zinc-400">
        {current === 0 ? "Log time today to start a new one." : best > current ? `Your best is ${days(best)}.` : "Your best yet."}
      </p>
    </>
  );
}

function FinishCard({ recap }: { recap: WeeklyRecap }): ReactElement {
  return (
    <>
      <CardTitle>Where your goals are headed</CardTitle>
      <ul className="flex flex-col gap-3">
        {recap.finishes.map((finish) => (
          <li key={finish.goalId} className="flex flex-col gap-0.5">
            <span className="font-semibold">{finish.title}</span>
            <ProjectionLine projection={finish.projection} subject="you" />
          </li>
        ))}
      </ul>
    </>
  );
}
