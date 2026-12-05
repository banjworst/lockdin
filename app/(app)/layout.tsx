import Link from "next/link";
import { Suspense, type ReactElement, type ReactNode } from "react";
import { signOut } from "@/app/(auth)/actions";
import { LiveProgressProvider } from "@/components/timer/live-progress";
import { TimerBarLoader } from "@/components/timer/timer-bar-loader";

/**
 * Shell for signed-in pages. The (app) route group adds this navigation without
 * changing URLs: /dashboard, /groups, and /join stay as they are.
 *
 * Layouts stay mounted while you move between pages, so the timer below keeps running
 * on every signed-in page. It reads request data, so it renders behind a Suspense boundary.
 * LiveProgressProvider lets progress bars on any page include the session that is running.
 */
export default function AppLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <>
      <header className="border-b border-zinc-200 dark:border-zinc-800">
        <nav className="mx-auto flex w-full max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/dashboard" className="font-bold tracking-tight">
            LockdIn
          </Link>
          <Link href="/goals" className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
            Goals
          </Link>
          <Link href="/groups" className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
            Groups
          </Link>
          <Link href="/friends" className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
            Friends
          </Link>
          <Link href="/sessions" className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
            History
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
      {/* Shares the open session with progress bars on the page below the timer. */}
      <LiveProgressProvider>
        <Suspense fallback={null}>
          <TimerBarLoader />
        </Suspense>
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8">{children}</main>
      </LiveProgressProvider>
    </>
  );
}
