export interface NamedTimezone {
  /** IANA name stored in the database. */
  id: string;
  /** Friendly name shown to users. */
  label: string;
}

/** Shown first in the timezone picker, in east-to-west order. */
export const US_TIMEZONES: readonly NamedTimezone[] = [
  { id: "America/New_York", label: "Eastern Time" },
  { id: "America/Chicago", label: "Central Time" },
  { id: "America/Denver", label: "Mountain Time" },
  { id: "America/Los_Angeles", label: "Pacific Time" },
];

const US_TIMEZONE_IDS = new Set(US_TIMEZONES.map((zone) => zone.id));

/** Friendly name for a timezone: "Central Time" for US zones, else "America/Puerto Rico" style. */
export function timezoneLabel(timezone: string): string {
  return US_TIMEZONES.find((zone) => zone.id === timezone)?.label ?? timezone.replaceAll("_", " ");
}

/**
 * Every other timezone for the "Other timezones" group, excluding the US ones above.
 * Includes the device timezone even if this runtime's list lacks it (older aliases).
 */
export function otherTimezones(allTimezones: readonly string[], deviceTimezone: string): string[] {
  const withDevice = allTimezones.includes(deviceTimezone)
    ? allTimezones
    : [deviceTimezone, ...allTimezones];
  return withDevice.filter((zone) => !US_TIMEZONE_IDS.has(zone));
}
