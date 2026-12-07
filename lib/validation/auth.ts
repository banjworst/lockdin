import { newPasswordError } from "./password";
import { toResult, type FieldErrors, type ValidationResult } from "./shared";

const EMAIL_MAX_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface Credentials {
  email: string;
  password: string;
}

export function validateEmail(rawEmail: string): { email: string; error?: string } {
  const email = rawEmail.trim().toLowerCase();
  if (!email) {
    return { email, error: "Enter your email." };
  }
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) {
    return { email, error: "Enter a valid email address." };
  }
  return { email };
}

/** Sign-up enforces the password rules in ./password. */
export function validateSignUp(raw: Credentials): ValidationResult<Credentials> {
  const { email, error: emailError } = validateEmail(raw.email);
  const passwordError = newPasswordError(raw.password);
  const errors: FieldErrors<Credentials> = {};
  if (emailError) {
    errors.email = emailError;
  }
  if (passwordError) {
    errors.password = passwordError;
  }
  return toResult({ email, password: raw.password }, errors);
}

/** Log-in only checks presence, so existing passwords are never rejected by new rules. */
export function validateLogIn(raw: Credentials): ValidationResult<Credentials> {
  const { email, error: emailError } = validateEmail(raw.email);
  const errors: FieldErrors<Credentials> = {};
  if (emailError) {
    errors.email = emailError;
  }
  if (!raw.password) {
    errors.password = "Enter your password.";
  }
  return toResult({ email, password: raw.password }, errors);
}

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
}

/** Changing a password: the current one must be given, and the new one meets the rules. */
export function validatePasswordChange(raw: PasswordChange): ValidationResult<PasswordChange> {
  const errors: FieldErrors<PasswordChange> = {};
  if (!raw.currentPassword) {
    errors.currentPassword = "Enter your current password.";
  }
  const newError = newPasswordError(raw.newPassword);
  if (newError) {
    errors.newPassword = newError;
  } else if (raw.newPassword === raw.currentPassword) {
    errors.newPassword = "Choose a password different from your current one.";
  }
  return toResult(raw, errors);
}
