import Link from "next/link";
import type { ReactElement, ReactNode } from "react";

/**
 * Shared shell for /login, /signup, and /check-email.
 * The (auth) folder is a route group: the parentheses keep it out of the URL.
 */
export default function AuthLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 text-2xl font-bold tracking-tight">
        LockdIn
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
