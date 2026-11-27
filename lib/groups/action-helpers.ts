import type { PostgrestError } from "@supabase/supabase-js";
import type { FormState } from "@/lib/auth/form-state";
import { describeError } from "@/lib/errors";
import { readString, isUuid } from "@/lib/validation/shared";
import { GENERIC_GROUP_ERROR, groupErrorMessage, isKnownGroupError } from "./errors";

export const NOT_ALLOWED: FormState = { error: "You can't do that in this group." };
export const INVALID_REQUEST: FormState = { error: GENERIC_GROUP_ERROR };

/** Reads a UUID field from a form, or null if missing or malformed. */
export function readUuid(formData: FormData, key: string): string | null {
  const value = readString(formData, key);
  return isUuid(value) ? value : null;
}

/** Turns a database error into form state, logging anything that is not an expected outcome. */
export function errorState(context: string, error: PostgrestError): FormState {
  if (!isKnownGroupError(error.code)) {
    console.error(`${context}: ${describeError(error)}`);
  }
  return { error: groupErrorMessage(error.code) };
}
