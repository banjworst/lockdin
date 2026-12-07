import Link from "next/link";
import { Suspense, type ReactElement, type ReactNode } from "react";
import { AccountMenu } from "@/components/layout/account-menu";
import { BottomTabBar, BottomTabBarView, TopNavLinks, TopNavLinksView } from "@/components/layout/app-nav";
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
      {/* Above the full-screen Locked In view (z-40), so the nav stays usable while it's open. */}
      <header className="relative z-45 border-b border-zinc-200 dark:border-zinc-800">
        <nav aria-label="Top" className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/dashboard" className="font-bold tracking-tight">
            LockdIn
          </Link>
          {/* The active-tab highlight reads the URL, so it streams in; the links show at once. */}
          <Suspense fallback={<TopNavLinksView pathname={null} />}>
            <TopNavLinks />
          </Suspense>
          <Suspense fallback={null}>
            <AccountMenu />
          </Suspense>
        </nav>
      </header>
      {/* Shares the open session with progress bars on the page below the timer. */}
      <LiveProgressProvider>
        <Suspense fallback={null}>
          <TimerBarLoader />
        </Suspense>
        {/* Extra bottom padding on phones keeps the last content above the tab bar. */}
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-8 pb-28 sm:pb-8">{children}</main>
      </LiveProgressProvider>
      <Suspense fallback={<BottomTabBarView pathname={null} />}>
        <BottomTabBar />
      </Suspense>
    </>
  );
}
