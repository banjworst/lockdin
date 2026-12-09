import { RATE_LIMITED, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";

// Custom SQLSTATE codes raised by send_connection_request
// (supabase/migrations/*_friends_visibility.sql).
const FRIEND_ERROR_MESSAGES: Record<string, string> = {
  LDSLF: "That's your own username.",
  LDCON: "You're already friends.",
  LDDUP: "You already sent them a request.",
  // Either of you blocked the other (supabase/migrations/*_reactions_reports_blocks.sql).
  LDBLK: "You can't send a request to that username.",
  [RATE_LIMITED]: RATE_LIMITED_MESSAGE,
};

export const GENERIC_FRIEND_ERROR = "Something went wrong. Please try again.";

/** Friendly message for a database error code, or a generic one for anything unexpected. */
export function friendErrorMessage(code: string | null | undefined): string {
  return (code && FRIEND_ERROR_MESSAGES[code]) || GENERIC_FRIEND_ERROR;
}

/** True when the code is one of ours, i.e. an expected outcome rather than a bug to log. */
export function isKnownFriendError(code: string | null | undefined): boolean {
  return Boolean(code && code in FRIEND_ERROR_MESSAGES);
}
