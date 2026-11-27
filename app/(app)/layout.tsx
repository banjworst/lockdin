import Link from "next/link";
import type { ReactElement, ReactNode } from "react";
import { signOut } from "@/app/(auth)/actions";

/**
 * Shell for signed-in pages. The (app) route group adds this navigation without
 * changing URLs: /dashboard, /groups, and /join stay as they are.
 */
export default function AppLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <>
      <header className="border-b border-zinc-200 dark:border-zinc-800">
        <nav className="mx-auto flex w-full max-w-2xl items-center gap-4 px-4 py-3">
          <Link href="/dashboard" className="font-bold tracking-tight">
            LockdIn
          </Link>
          <Link href="/goals" className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
            Goals
          </Link>
          <Link href="/groups" className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
            Groups
          </Link>
          <form action={signOut} className="ml-auto">
            <button
              type="submit"
              className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              Sign out
            </button>
          </form>
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8">{children}</main>
    </>
  );
}
