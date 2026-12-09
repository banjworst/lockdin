import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { StreakBadge } from "@/components/goals/streak-badge";
import { Avatar, AvatarProvider } from "@/components/ui/avatar";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";
import { getMyStreak } from "@/lib/progress/queries";
import { timezoneLabel } from "@/lib/timezones";

export const metadata: Metadata = { title: "You · LockdIn" };

const LINKS = [
  { href: "/goals", label: "Goals", note: "Targets, deadlines and who sees each goal" },
  { href: "/sessions", label: "History", note: "Every session you've logged" },
  { href: "/recap", label: "Weekly recap", note: "Last week at a glance" },
  { href: "/friends", label: "Friends", note: "Requests and the people you're connected with" },
  { href: "/settings", label: "Settings", note: "Profile, weekly target, notifications and account" },
] as const;

export default function YouPage(): ReactElement {
  return (
    <Suspense fallback={<PageSkeleton layout="home" />}>
      <YouContent />
    </Suspense>
  );
}

async function YouContent(): Promise<ReactElement> {
  const { user, profile } = await requireProfile("/you");
  const [avatars, streak] = await Promise.all([getAvatarUrls([user.id]), getMyStreak(profile.timezone)]);
  return (
    <AvatarProvider urls={avatars}>
      <header className="flex items-center gap-3">
        <Avatar userId={user.id} displayName={profile.displayName} />
        <div>
          <h1 className="text-2xl font-semibold">{profile.displayName}</h1>
          <p className="text-sm text-zinc-500">
            @{profile.username} · {timezoneLabel(profile.timezone)}
          </p>
        </div>
      </header>
      <StreakBadge streak={streak} />
      <nav aria-label="Your pages">
        <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {LINKS.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{link.label}</span>
                  <span className="text-sm text-zinc-500">{link.note}</span>
                </span>
                <span aria-hidden="true" className="text-zinc-400">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </AvatarProvider>
  );
}
