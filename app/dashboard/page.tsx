import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { signOut } from "@/app/(auth)/actions";
import { requireProfile } from "@/lib/auth/session";
import { timezoneLabel } from "@/lib/timezones";

export const metadata: Metadata = { title: "Dashboard · LockdIn" };

export default function DashboardPage(): ReactElement {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

/** Placeholder until goals and the timer exist (steps 5 and 6). */
async function DashboardContent(): Promise<ReactElement> {
  const { profile } = await requireProfile();

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Hi, {profile.displayName}</h1>
          <p className="text-sm text-zinc-500">
            @{profile.username} · {timezoneLabel(profile.timezone)}
          </p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Sign out
          </button>
        </form>
      </header>
      <p className="text-zinc-600 dark:text-zinc-400">
        Your goals and timer will show up here.
      </p>
    </>
  );
}
