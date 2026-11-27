export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export type ValidationResult<T> =
  | { isValid: true; value: T }
  | { isValid: false; fieldErrors: FieldErrors<T> };

/** Reads a text field from FormData. Missing fields and file uploads become "". */
export function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Builds a ValidationResult from collected errors. */
export function toResult<T>(value: T, fieldErrors: FieldErrors<T>): ValidationResult<T> {
  return Object.keys(fieldErrors).length === 0
    ? { isValid: true, value }
    : { isValid: false, fieldErrors };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a UUID string, e.g. ids passed back from forms or URLs. */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
