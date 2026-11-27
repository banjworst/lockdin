import type { ReactElement } from "react";
import { PASSWORD_RULES } from "@/lib/validation/password";

interface PasswordChecklistProps {
  id: string;
  password: string;
}

/** Live list of password rules that ticks off each one as it is met. */
export function PasswordChecklist({ id, password }: PasswordChecklistProps): ReactElement {
  return (
    <ul id={id} className="flex flex-col gap-1 text-sm">
      {PASSWORD_RULES.map((rule) => {
        const isMet = rule.isMetBy(password);
        return (
          <li
            key={rule.id}
            className={isMet ? "text-emerald-700 dark:text-emerald-400" : "text-zinc-500"}
          >
            <span aria-hidden="true">{isMet ? "✓" : "○"}</span> {rule.label}
            <span className="sr-only">{isMet ? " (done)" : " (missing)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
