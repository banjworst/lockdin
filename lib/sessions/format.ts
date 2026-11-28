// Session history display helpers (PRD 4.4). Times are stored in UTC and shown on the
// viewer's own clock.

import { isUuid } from "@/lib/validation/shared";
import { localDay } from "@/lib/weeks/format";

/** Where the next page starts: the last row's start time (as the database sent it) and id. */
export interface SessionCursor {
  startedAt: string;
  id: string;
}

// Timestamps from the database keep microseconds ("2026-11-28T10:00:00.123456+00:00"), so
// the cursor keeps the original text rather than round-tripping through Date.
const TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

/** "2026-11-28T10:00:00+00:00_<uuid>" for the URL's ?before= parameter. */
export function writeCursor(cursor: SessionCursor): string {
  return `${cursor.startedAt}_${cursor.id}`;
}

/** Reads ?before=; anything malformed means the first page. */
export function readCursor(value: string | readonly string[] | undefined): SessionCursor | null {
  if (typeof value !== "string") {
    return null;
  }
  const split = value.lastIndexOf("_");
  if (split === -1) {
    return null;
  }
  const startedAt = value.slice(0, split);
  const id = value.slice(split + 1);
  if (!TIMESTAMP_PATTERN.test(startedAt) || Number.isNaN(Date.parse(startedAt)) || !isUuid(id)) {
    return null;
  }
  return { startedAt, id };
}

/** "9:05 AM" on the given clock. */
export function formatTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );
}

/** "Saturday, Nov 28, 2026" on the given clock. */
export function formatFullDate(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

const DAY_MS = 86_400_000;

/** "Today", "Yesterday", "Mon, Nov 23", or "Mon, Nov 23, 2025" in another year. `day` is YYYY-MM-DD. */
export function dayLabel(day: string, timezone: string, nowMs: number): string {
  const today = localDay(timezone, nowMs);
  if (day === today) {
    return "Today";
  }
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
  if (day === yesterday) {
    return "Yesterday";
  }
  const options: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" };
  if (day.slice(0, 4) !== today.slice(0, 4)) {
    options.year = "numeric";
  }
  return new Intl.DateTimeFormat("en-US", options).format(new Date(`${day}T00:00:00Z`));
}

export interface DayGroup<T> {
  day: string;
  label: string;
  items: T[];
}

/** Groups items (already newest first) by the day they started on the given clock. */
export function groupByDay<T extends { startedAt: string }>(
  items: readonly T[],
  timezone: string,
  nowMs: number,
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const day = localDay(timezone, Date.parse(item.startedAt));
    const last = groups.at(-1);
    if (last?.day === day) {
      last.items.push(item);
    } else {
      groups.push({ day, label: dayLabel(day, timezone, nowMs), items: [item] });
    }
  }
  return groups;
}

/** How a session ended, in words. */
export function endReasonLabel(endReason: string | null): string {
  return endReason === "expired" ? "Ended at a check-in no one answered" : "Ended";
}

export interface Stretch {
  startedAt: string;
  endedAt: string;
}

export type TimelineSegment =
  | { kind: "working"; startedAt: string; endedAt: string; seconds: number }
  | { kind: "paused"; startedAt: string; endedAt: string; seconds: number };

/**
 * A session's running stretches in order, with the paused gaps between them
 * ("Still Lockd In?" pauses). Paused time never counts toward the session.
 */
export function buildTimeline(stretches: readonly Stretch[]): TimelineSegment[] {
  const sorted = [...stretches].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  const segments: TimelineSegment[] = [];
  sorted.forEach((stretch, index) => {
    const previous = sorted[index - 1];
    if (previous && Date.parse(stretch.startedAt) > Date.parse(previous.endedAt)) {
      segments.push({
        kind: "paused",
        startedAt: previous.endedAt,
        endedAt: stretch.startedAt,
        seconds: secondsBetween(previous.endedAt, stretch.startedAt),
      });
    }
    segments.push({
      kind: "working",
      startedAt: stretch.startedAt,
      endedAt: stretch.endedAt,
      seconds: secondsBetween(stretch.startedAt, stretch.endedAt),
    });
  });
  return segments;
}

function secondsBetween(from: string, to: string): number {
  return Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 1000));
}
