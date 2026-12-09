import Link from "next/link";
import type { ReactElement } from "react";
import { buttonClass } from "./button-styles";

interface EmptyStateProps {
  /** Optional: a list's own message is often enough. */
  title?: string;
  body: string;
  /** The next step, as a button. */
  action?: { href: string; label: string };
}

/** What an empty list shows: what goes here, and how to fill it. */
export function EmptyState({ title, body, action }: EmptyStateProps): ReactElement {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-zinc-300 p-5 dark:border-zinc-700">
      {title ? <p className="font-medium">{title}</p> : null}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{body}</p>
      {action ? (
        <Link href={action.href} className={`${buttonClass("primary", "sm")} mt-1`}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}
