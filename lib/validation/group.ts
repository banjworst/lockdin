import { GROUP_DESCRIPTION_MAX_LENGTH, GROUP_NAME_MAX_LENGTH } from "@/lib/groups/constants";
import { USERNAME_PATTERN, canonicalTimezone } from "./profile";
import { toResult, type FieldErrors, type ValidationResult } from "./shared";

export interface GroupInput {
  name: string;
  description: string;
  timezone: string;
}

export function validateGroup(raw: GroupInput): ValidationResult<GroupInput> {
  const name = raw.name.trim();
  const description = raw.description.trim();
  const timezone = canonicalTimezone(raw.timezone);
  const errors: FieldErrors<GroupInput> = {};

  if (!name) {
    errors.name = "Enter a group name.";
  } else if (name.length > GROUP_NAME_MAX_LENGTH) {
    errors.name = `Use at most ${GROUP_NAME_MAX_LENGTH} characters.`;
  }
  if (description.length > GROUP_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Use at most ${GROUP_DESCRIPTION_MAX_LENGTH} characters.`;
  }
  if (!timezone) {
    errors.timezone = "Choose a valid timezone.";
  }

  return toResult({ name, description, timezone: timezone ?? "" }, errors);
}

/** Normalizes a username typed into the invite box, accepting an optional leading "@". */
export function validateInviteUsername(raw: string): ValidationResult<{ username: string }> {
  const username = raw.trim().replace(/^@/, "").toLowerCase();
  if (!USERNAME_PATTERN.test(username)) {
    return {
      isValid: false,
      fieldErrors: { username: "Enter a username (3-20 letters, numbers, or underscores)." },
    };
  }
  return { isValid: true, value: { username } };
}
