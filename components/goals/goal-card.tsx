import Link from "next/link";
import type { ReactElement } from "react";
import { GOAL_VISIBILITY_LABELS } from "@/lib/goals/constants";
import { formatDeadline } from "@/lib/goals/format";
import type { Goal } from "@/lib/goals/queries";
import { ProgressBar } from "./progress-bar";
import { ProjectedFinish, type ProjectionSubject } from "./projected-finish";

interface GoalCardProps {
  goal: Goal;
  /** Link to the edit page; only for the goal's owner. */
  href?: string;
  /** Extra line, e.g. who owns it or where it is shared. */
  subtitle?: string;
  /** Show the projected finish date (needs goal.pace), on the viewer's calendar. */
  projection?: { timezone: string; subject: ProjectionSubject };
}

export function GoalCard({ goal, href, subtitle, projection }: GoalCardProps): ReactElement {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{goal.title}</p>
          {subtitle ? <p className="text-sm text-zinc-500">{subtitle}</p> : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-zinc-500">
          {goal.visibility !== "groups" ? (
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">
              {GOAL_VISIBILITY_LABELS[goal.visibility]}
            </span>
          ) : null}
          {goal.deadline ? <span>Due {formatDeadline(goal.deadline)}</span> : null}
        </div>
      </div>
      <ProgressBar goalId={goal.id} loggedSeconds={goal.loggedSeconds} targetHours={goal.targetHours} />
      {projection && goal.pace ? (
        <ProjectedFinish
          goalId={goal.id}
          loggedSeconds={goal.loggedSeconds}
          targetHours={goal.targetHours}
          deadline={goal.deadline}
          pace={goal.pace}
          timezone={projection.timezone}
          subject={projection.subject}
        />
      ) : null}
    </>
  );
  const className = "flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800";

  return (
    <li>
      {href ? (
        <Link href={href} className={`${className} hover:bg-zinc-50 dark:hover:bg-zinc-900`}>
          {body}
        </Link>
      ) : (
        <div className={className}>{body}</div>
      )}
    </li>
  );
}
