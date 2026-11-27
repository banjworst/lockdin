const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export interface LinkExpiry {
  isExpired: boolean;
  /** e.g. "Expires in 23 hours", "Expires in 5 minutes", "Expired". */
  label: string;
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** Describes how long an invite link has left, for the admin panel. */
export function describeLinkExpiry(expiresAt: string, now: Date): LinkExpiry {
  const remainingMs = new Date(expiresAt).getTime() - now.getTime();
  if (remainingMs <= 0) {
    return { isExpired: true, label: "Expired" };
  }
  if (remainingMs < HOUR_MS) {
    return { isExpired: false, label: `Expires in ${plural(Math.max(1, Math.ceil(remainingMs / MINUTE_MS)), "minute")}` };
  }
  // Nearest hour, so a link made seconds ago reads "24 hours" rather than "23 hours".
  return { isExpired: false, label: `Expires in ${plural(Math.round(remainingMs / HOUR_MS), "hour")}` };
}
