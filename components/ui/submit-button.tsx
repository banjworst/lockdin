import type { ReactElement, ReactNode } from "react";

interface SubmitButtonProps {
  isPending: boolean;
  pendingLabel: string;
  children: ReactNode;
}

export function SubmitButton({ isPending, pendingLabel, children }: SubmitButtonProps): ReactElement {
  return (
    <button
      type="submit"
      disabled={isPending}
      className="rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
    >
      {isPending ? pendingLabel : children}
    </button>
  );
}
