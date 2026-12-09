"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";
import { requestLockIn } from "@/lib/timer/lock-in-event";

interface NavItem {
  href: string;
  label: string;
  icon: ReactElement;
  /** Other pages that belong to this tab, e.g. Friends under Groups. */
  also?: string[];
}

const ICON_PROPS = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const HOME: NavItem = {
  href: "/dashboard",
  label: "Home",
  icon: (
    <svg {...ICON_PROPS}>
      <path d="M3 11l9-7 9 7" />
      <path d="M5 10v10h14V10" />
    </svg>
  ),
};

const GROUPS: NavItem = {
  href: "/groups",
  label: "Groups",
  also: ["/friends", "/join"],
  icon: (
    <svg {...ICON_PROPS}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M17 14c2.5 0 4 1.8 4 4.5" />
    </svg>
  ),
};

const ACTIVITY: NavItem = {
  href: "/activity",
  label: "Activity",
  icon: (
    <svg {...ICON_PROPS}>
      <path d="M3 12h4l3-7 4 14 3-7h4" />
    </svg>
  ),
};

const YOU: NavItem = {
  href: "/you",
  label: "You",
  also: ["/goals", "/sessions", "/settings", "/recap"],
  icon: (
    <svg {...ICON_PROPS}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" />
    </svg>
  ),
};

/** Top bar on wider screens (Home is the logo there). */
const TOP_ITEMS: NavItem[] = [GROUPS, ACTIVITY, YOU];

function under(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** True for the item's pages and anything under them, e.g. /groups/123 for Groups. */
function isActive(pathname: string | null, item: NavItem): boolean {
  return pathname !== null && [item.href, ...(item.also ?? [])].some((href) => under(pathname, href));
}

/**
 * Each nav comes in two parts. The *View takes the current path (null: no highlight) and
 * uses no hooks, so it can be the <Suspense> fallback. The wrapper reads usePathname,
 * which is request data and must render behind <Suspense> on prerendered pages.
 */
interface NavViewProps {
  pathname: string | null;
}

export function TopNavLinks(): ReactElement {
  return <TopNavLinksView pathname={usePathname()} />;
}

export function BottomTabBar(): ReactElement {
  return <BottomTabBarView pathname={usePathname()} />;
}

/** Links in the top bar, from small tablets up. Home is the LockdIn logo there. */
export function TopNavLinksView({ pathname }: NavViewProps): ReactElement {
  return (
    <div className="hidden items-center gap-4 sm:flex">
      {TOP_ITEMS.map((item) => {
        const active = isActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`text-sm hover:text-zinc-900 dark:hover:text-zinc-100 ${
              active ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-600 dark:text-zinc-400"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

/**
 * Tab bar fixed to the bottom of the screen on phones, within thumb reach:
 * Home · Groups · Lock In · Activity · You.
 */
export function BottomTabBarView({ pathname }: NavViewProps): ReactElement {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-45 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-zinc-800 dark:bg-zinc-950/95"
    >
      <ul className="grid grid-cols-5 items-end">
        <TabLink item={HOME} pathname={pathname} />
        <TabLink item={GROUPS} pathname={pathname} />
        <li className="flex justify-center">
          <button
            type="button"
            onClick={requestLockIn}
            className="-mt-4 flex size-14 flex-col items-center justify-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white shadow-lg active:scale-95 dark:bg-zinc-100 dark:text-zinc-900"
          >
            <svg {...ICON_PROPS} width={20} height={20}>
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            Lock In
          </button>
        </li>
        <TabLink item={ACTIVITY} pathname={pathname} />
        <TabLink item={YOU} pathname={pathname} />
      </ul>
    </nav>
  );
}

function TabLink({ item, pathname }: { item: NavItem; pathname: string | null }): ReactElement {
  const active = isActive(pathname, item);
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-11 flex-col items-center gap-0.5 py-2 text-xs ${
          active ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-500 dark:text-zinc-400"
        }`}
      >
        {item.icon}
        {item.label}
      </Link>
    </li>
  );
}
