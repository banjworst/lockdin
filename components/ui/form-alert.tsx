import type { ReactElement } from "react";

interface FormAlertProps {
  message?: string;
}

/** Form-level error. Always rendered so screen readers announce changes. */
export function FormAlert({ message }: FormAlertProps): ReactElement {
  return (
    <p
      role="alert"
      aria-live="polite"
      className={message ? "rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300" : "sr-only"}
    >
      {message ?? ""}
    </p>
  );
}
