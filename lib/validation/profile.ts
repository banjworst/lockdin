import { toResult, type FieldErrors, type ValidationResult } from "./shared";

// Keep in sync with the profiles table constraints in supabase/migrations.
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const DISPLAY_NAME_MAX_LENGTH = 50;

export interface ProfileInput {
  username: string;
  displayName: string;
  timezone: string;
}

/**
 * Returns the canonical IANA name for a timezone, or null if it is not valid.
 * Intl throws a RangeError for unknown zones; that is the validity check itself.
 */
export function canonicalTimezone(rawTimezone: string): string | null {
  const timezone = rawTimezone.trim();
  if (!timezone) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: timezone }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

export function validateProfile(raw: ProfileInput): ValidationResult<ProfileInput> {
  const username = raw.username.trim().toLowerCase();
  const displayName = raw.displayName.trim();
  const timezone = canonicalTimezone(raw.timezone);
  const errors: FieldErrors<ProfileInput> = {};

  if (!USERNAME_PATTERN.test(username)) {
    errors.username = "Use 3-20 lowercase letters, numbers, or underscores.";
  }
  if (!displayName) {
    errors.displayName = "Enter a display name.";
  } else if (displayName.length > DISPLAY_NAME_MAX_LENGTH) {
    errors.displayName = `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.`;
  }
  if (!timezone) {
    errors.timezone = "Choose a valid timezone.";
  }

  return toResult({ username, displayName, timezone: timezone ?? "" }, errors);
}

export interface ProfileSettingsInput {
  displayName: string;
  timezone: string;
}

/** Settings can change the display name and timezone; the username stays as chosen. */
export function validateProfileSettings(raw: ProfileSettingsInput): ValidationResult<ProfileSettingsInput> {
  const displayName = raw.displayName.trim();
  const timezone = canonicalTimezone(raw.timezone);
  const errors: FieldErrors<ProfileSettingsInput> = {};
  if (!displayName) {
    errors.displayName = "Enter a display name.";
  } else if (displayName.length > DISPLAY_NAME_MAX_LENGTH) {
    errors.displayName = `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.`;
  }
  if (!timezone) {
    errors.timezone = "Choose a valid timezone.";
  }
  return toResult({ displayName, timezone: timezone ?? "" }, errors);
}
