// Single source of truth for password rules, shared by server validation and the
// sign-up checklist. Mirror these in Supabase (Authentication > Sign In / Providers >
// Email > Password requirements) so the Auth API enforces them too.

export const PASSWORD_MIN_LENGTH = 8;
// bcrypt, which Supabase Auth uses, ignores bytes past 72.
export const PASSWORD_MAX_LENGTH = 72;
// The symbol set Supabase Auth accepts for its "symbols" requirement.
const SPECIAL_CHARACTER = /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/;

export interface PasswordRule {
  id: "length" | "lowercase" | "uppercase" | "number" | "special";
  label: string;
  isMetBy: (password: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: "length",
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    isMetBy: (password) => password.length >= PASSWORD_MIN_LENGTH,
  },
  { id: "lowercase", label: "A lowercase letter", isMetBy: (password) => /[a-z]/.test(password) },
  { id: "uppercase", label: "An uppercase letter", isMetBy: (password) => /[A-Z]/.test(password) },
  { id: "number", label: "A number", isMetBy: (password) => /[0-9]/.test(password) },
  {
    id: "special",
    label: "A special character, like ! @ # $",
    isMetBy: (password) => SPECIAL_CHARACTER.test(password),
  },
];

export function unmetPasswordRules(password: string): PasswordRule[] {
  return PASSWORD_RULES.filter((rule) => !rule.isMetBy(password));
}

/** Error message for a new password, or undefined if it meets every rule. */
export function newPasswordError(password: string): string | undefined {
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  }
  const unmet = unmetPasswordRules(password);
  if (unmet.length === 0) {
    return undefined;
  }
  return `Password needs: ${unmet.map((rule) => rule.label.toLowerCase()).join(", ")}.`;
}
