"use client";

import type { ReactElement } from "react";
import { useLiveProgress } from "@/components/timer/live-progress";
import { formatDeadline, hoursToSeconds } from "@/lib/goals/format";
import type { GoalPace } from "@/lib/goals/queries";
import { projectFinish, type Projection } from "@/lib/progress/projection";

export type ProjectionSubject = "you" | "group";

interface ProjectedFinishProps {
  goalId: string;
  loggedSeconds: number;
  targetHours: number | null;
  deadline: string | null;
  pace: GoalPace;
  /** The viewer's timezone: the finish date is a day on their calendar. */
  timezone: string;
  /** Whose pace it is: your own goal, or a group's common goal. */
  subject: ProjectionSubject;
}

/**
 * "If you keep going at this rate, you will finish by Jan 8, 2027" (PRD 4.8). A running
 * session on the goal counts as it goes, so the date moves while you work.
 */
export function ProjectedFinish(props: ProjectedFinishProps): ReactElement | null {
  const { live } = useLiveProgress();
  const liveSeconds = live?.goalId === props.goalId ? live.elapsedSeconds : 0;
  const projection = projectFinish({
    targetSeconds: props.targetHours === null ? null : hoursToSeconds(props.targetHours),
    totalSeconds: props.loggedSeconds + liveSeconds,
    recentSeconds: props.pace.recentSeconds + liveSeconds,
    goalCreatedAtMs: props.pace.goalCreatedAtMs,
    asOfMs: props.pace.asOfMs,
    deadline: props.deadline,
    timezone: props.timezone,
  });
  return <ProjectionLine projection={projection} subject={props.subject} />;
}

/** The projection as a sentence, with the deadline comparison colored. Nothing for "reached". */
export function ProjectionLine({ projection, subject }: { projection: Projection; subject: ProjectionSubject }): ReactElement | null {
  const text = projectionText(projection, subject);
  if (text === null) {
    return null;
  }
  return (
    <p data-testid="projected-finish" className="text-sm text-zinc-600 dark:text-zinc-400">
      {text.main}
      {text.deadline ? (
        <>
          {" "}
          <span className={text.deadline.behind ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}>
            {text.deadline.label}
          </span>
        </>
      ) : null}
    </p>
  );
}

interface ProjectionText {
  main: string;
  deadline: { label: string; behind: boolean } | null;
}

function projectionText(projection: Projection, subject: ProjectionSubject): ProjectionText | null {
  const yours = subject === "you";
  switch (projection.kind) {
    case "no-target":
      return yours ? { main: "Set a target to see when you'll finish.", deadline: null } : null;
    case "reached":
      return null;
    case "not-enough-data":
      return {
        main: yours ? "Log a bit more time to see when you'll finish." : "A finish date shows once the group logs a bit more time.",
        deadline: null,
      };
    case "too-slow":
      return { main: "At this rate, finishing is more than 5 years away.", deadline: null };
    case "on-pace": {
      const date = formatDeadline(projection.finishDate);
      return {
        main: yours
          ? `If you keep going at this rate, you will finish by ${date}.`
          : `If the group keeps going at this rate, it will finish by ${date}.`,
        deadline: projection.daysAhead === null ? null : deadlineText(projection.daysAhead),
      };
    }
  }
}

function deadlineText(daysAhead: number): { label: string; behind: boolean } {
  if (daysAhead === 0) {
    return { label: "That's right on the deadline.", behind: false };
  }
  const days = Math.abs(daysAhead);
  const unit = days === 1 ? "day" : "days";
  return daysAhead > 0
    ? { label: `That's ${days} ${unit} before the deadline.`, behind: false }
    : { label: `That's ${days} ${unit} after the deadline.`, behind: true };
}
