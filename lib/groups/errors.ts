import { RATE_LIMITED, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { MAX_GROUP_MEMBERS } from "./constants";

/** Shown when an invite or friend request names a username no one has. */
export const UNKNOWN_USERNAME_MESSAGE = "No one has that username. Check the spelling.";

// Custom SQLSTATE codes raised by the database (supabase/migrations/*_group_invites.sql).
const GROUP_ERROR_MESSAGES: Record<string, string> = {
  LDFUL: `This group is full (${MAX_GROUP_MEMBERS} members max).`,
  LDADM: "Make someone else an admin first.",
  LDMEM: "They're already in this group.",
  LDDUP: "They already have an invite to this group.",
  LDPRM: "Only group admins can do that.",
  LDTOK: "This invite link is invalid or was turned off. Ask for a new one.",
  LDNIV: "That invite is no longer available.",
  LDEXP: "This invite link has expired. Ask the group admin for a new one.",
  // Either of you blocked the other (supabase/migrations/*_reactions_reports_blocks.sql).
  LDBLK: "You can't invite that username.",
  [RATE_LIMITED]: RATE_LIMITED_MESSAGE,
};

export const GENERIC_GROUP_ERROR = "Something went wrong. Please try again.";

/** Friendly message for a database error code, or a generic one for anything unexpected. */
export function groupErrorMessage(code: string | null | undefined): string {
  return (code && GROUP_ERROR_MESSAGES[code]) || GENERIC_GROUP_ERROR;
}

/** True when the code is one of ours, i.e. an expected outcome rather than a bug to log. */
export function isKnownGroupError(code: string | null | undefined): boolean {
  return Boolean(code && code in GROUP_ERROR_MESSAGES);
}
