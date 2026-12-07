import Link from "next/link";
import type { ReactElement, ReactNode } from "react";
import { Padlock } from "@/components/ui/padlock";

/**
 * Shared shell for /login, /signup, and /check-email.
 * The (auth) folder is a route group: the parentheses keep it out of the URL.
 */
export default function AuthLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 flex flex-col items-center gap-2 text-2xl font-bold tracking-tight">
        {/* Opens and closes slowly; holds still (closed) for reduced motion. */}
        <Padlock motion="loop" className="size-9 text-emerald-600 dark:text-emerald-400" />
        LockdIn
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
