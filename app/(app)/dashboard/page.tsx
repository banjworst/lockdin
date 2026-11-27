import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { requireProfile } from "@/lib/auth/session";
import { timezoneLabel } from "@/lib/timezones";

export const metadata: Metadata = { title: "Dashboard · LockdIn" };

export default function DashboardPage(): ReactElement {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <DashboardContent />
    </Suspense>
  );
}

/** Placeholder until goals and the timer exist (steps 5 and 6). */
async function DashboardContent(): Promise<ReactElement> {
  const { profile } = await requireProfile();

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">Hi, {profile.displayName}</h1>
        <p className="text-sm text-zinc-500">
          @{profile.username} · {timezoneLabel(profile.timezone)}
        </p>
      </header>
      <p className="text-zinc-600 dark:text-zinc-400">
        Your goals and timer will show up here. For now, start a{" "}
        <Link href="/groups" className="font-medium text-zinc-900 underline dark:text-zinc-100">
          group
        </Link>
        .
      </p>
    </>
  );
}
