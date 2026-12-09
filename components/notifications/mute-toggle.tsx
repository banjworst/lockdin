"use client";

import { useState, useTransition, type ReactElement } from "react";
import { setMuted } from "@/app/(app)/notifications/actions";

interface MuteToggleProps {
  userId: string;
  displayName: string;
  isMuted: boolean;
}

/** Turns someone's "is Locked In" alerts off or back on. */
export function MuteToggle({ userId, displayName, isMuted: initial }: MuteToggleProps): ReactElement {
  const [isMuted, setIsMuted] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onClick(): void {
    const next = !isMuted;
    setIsMuted(next);
    setError(null);
    startTransition(async () => {
      const result = await setMuted(userId, next);
      if (result.error) {
        setIsMuted(!next);
        setError(result.error);
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={isPending}
        aria-pressed={isMuted}
        className="text-sm text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
      >
        {isMuted ? `Turn on Locked In alerts from ${displayName}` : `Mute Locked In alerts from ${displayName}`}
      </button>
      {error ? (
        <span role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </span>
      ) : null}
    </span>
  );
}
