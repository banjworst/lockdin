"use client";

import Link from "next/link";
import type { ReactElement } from "react";
import { buttonClass } from "@/components/ui/button-styles";

interface ErrorPageProps {
  error: Error & { digest?: string };
  retry: () => void;
}

/**
 * Shown when a signed-in page fails to load (e.g. the database is unreachable).
 * In production, Next replaces server error details with a reference code (digest),
 * which matches the server logs, so we show our own message plus that code.
 */
export default function AppError({ error, retry }: ErrorPageProps): ReactElement {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <h1 className="text-xl font-semibold">Something went wrong loading this page</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Your data is safe. Try again, and if it keeps happening, come back in a few minutes.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => retry()} className={buttonClass("primary", "sm")}>
          Try again
        </button>
        <Link href="/dashboard" className={buttonClass("secondary", "sm")}>
          Go to dashboard
        </Link>
      </div>
      {error.digest ? <p className="text-xs text-zinc-500">Reference: {error.digest}</p> : null}
    </div>
  );
}
