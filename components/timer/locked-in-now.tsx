"use client";

import type { ReactElement } from "react";
import { Avatar } from "@/components/ui/avatar";
import { lockedInNow } from "@/lib/timer/live-status";
import type { StatusPerson } from "@/lib/timer/queries";
import { LiveStatusPill, useLiveStatuses } from "./live-status";

/**
 * Group mates and friends who are Locked In right now, longest first, updating live.
 * Shows only who and for how long, never which goal: it could be a private one.
 * Must be inside a LiveStatusProvider that includes everyone in `people`.
 */
export function LockedInNow({ people }: { people: StatusPerson[] }): ReactElement {
  const statuses = useLiveStatuses();
  const active = lockedInNow(people, statuses);

  return (
    <section aria-labelledby="locked-in-now" className="flex flex-col gap-3">
      <h2 id="locked-in-now" className="font-semibold">
        Locked in now
      </h2>
      {active.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">No one in your groups or friends is locked in right now.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {active.map((person) => (
            <li key={person.userId} className="flex items-center justify-between gap-3 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar userId={person.userId} displayName={person.displayName} />
                <div className="min-w-0">
                  <p className="truncate font-medium">{person.displayName}</p>
                  <p className="truncate text-sm text-zinc-500">@{person.username}</p>
                </div>
              </div>
              <LiveStatusPill userId={person.userId} showDuration />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
