"use client";

import { useSyncExternalStore, type ReactElement } from "react";
import { US_TIMEZONES, otherTimezones } from "@/lib/timezones";

const FALLBACK_TIMEZONE = "UTC";

function subscribeNoop(): () => void {
  return () => {};
}

function getDeviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || FALLBACK_TIMEZONE;
}

function getServerTimezone(): null {
  return null;
}

interface TimezoneSelectProps {
  /** Value to restore after a failed submit. */
  defaultValue?: string;
  /** Preferred starting value, e.g. the user's own timezone. Falls back to the device's. */
  initialTimezone?: string;
  hint?: string;
  error?: string;
}

const DEFAULT_HINT = "Set from your device. Change it if it is wrong.";

/**
 * Timezone picker that defaults to the device's timezone.
 * The server cannot know the device timezone, so the server render shows a placeholder
 * and the browser fills in the real list. useSyncExternalStore does this without a
 * hydration mismatch.
 */
export function TimezoneSelect({
  defaultValue,
  initialTimezone,
  hint = DEFAULT_HINT,
  error,
}: TimezoneSelectProps): ReactElement {
  const deviceTimezone = useSyncExternalStore(subscribeNoop, getDeviceTimezone, getServerTimezone);
  const selected = defaultValue || initialTimezone || deviceTimezone;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="timezone" className="text-sm font-medium">
        Timezone
      </label>
      <select
        // Remount once the device timezone is known so defaultValue applies.
        key={deviceTimezone ?? "server"}
        id="timezone"
        name="timezone"
        required
        disabled={!deviceTimezone}
        defaultValue={selected ?? ""}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "timezone-error" : "timezone-hint"}
        className="rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-base dark:border-zinc-700 dark:bg-zinc-900"
      >
        {deviceTimezone ? (
          <>
            <optgroup label="United States">
              {US_TIMEZONES.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Other timezones">
              {otherTimezones(Intl.supportedValuesOf("timeZone"), selected ?? deviceTimezone).map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll("_", " ")}
                </option>
              ))}
            </optgroup>
          </>
        ) : (
          <option value="">Detecting your timezone…</option>
        )}
      </select>
      {error ? (
        <p id="timezone-error" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : (
        <p id="timezone-hint" className="text-sm text-zinc-500">
          {hint}
        </p>
      )}
    </div>
  );
}
