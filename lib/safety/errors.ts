import { RATE_LIMITED } from "@/lib/rate-limit";

// Codes raised by toggle_reaction, block_user and report_user
// (supabase/migrations/*_reactions_reports_blocks.sql).
const SAFETY_ERROR_MESSAGES: Record<string, string> = {
  LDSNF: "That session isn't available.",
  LDBLK: "You can't react to this session.",
  LDSLF: "That's you.",
  LDNOU: "That person isn't available.",
  [RATE_LIMITED]: "You've done that too many times. Try again later.",
};

export const GENERIC_SAFETY_ERROR = "Something went wrong. Please try again.";

export function safetyErrorMessage(code: string | null | undefined): string {
  return (code && SAFETY_ERROR_MESSAGES[code]) || GENERIC_SAFETY_ERROR;
}

export function isKnownSafetyError(code: string | null | undefined): boolean {
  return Boolean(code && code in SAFETY_ERROR_MESSAGES);
}
