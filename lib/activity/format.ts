import { dayLabel } from "@/lib/sessions/format";
import { localDay } from "@/lib/weeks/format";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * When a feed item happened, relative to `nowMs`: "Just now", "12m ago", "3h ago" for
 * today; then "Yesterday", "Mon, Nov 23" on the viewer's calendar.
 */
export function feedTimeLabel(iso: string, timezone: string, nowMs: number): string {
  const ms = Date.parse(iso);
  const ago = Math.max(0, nowMs - ms);
  const day = localDay(timezone, ms);
  if (day === localDay(timezone, nowMs)) {
    if (ago < MINUTE_MS) {
      return "Just now";
    }
    if (ago < HOUR_MS) {
      return `${Math.floor(ago / MINUTE_MS)}m ago`;
    }
    return `${Math.floor(ago / HOUR_MS)}h ago`;
  }
  return dayLabel(day, timezone, nowMs);
}
