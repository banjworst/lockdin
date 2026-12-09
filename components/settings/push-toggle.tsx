"use client";

import { useEffect, useState, type ReactElement } from "react";
import { currentSubscription, detectSupport, turnOff, turnOn, VAPID_PUBLIC_KEY } from "@/lib/push/browser";

type ToggleState =
  | { kind: "checking" }
  | { kind: "needs-home-screen" }
  | { kind: "unsupported" }
  | { kind: "blocked" }
  | { kind: "ready"; isOn: boolean };

/**
 * The one notifications switch. Off until the person turns it on; turning it on is what
 * asks the browser for permission. It applies to this browser: each phone or computer
 * opts in on its own, the way web push works.
 */
export function PushToggle(): ReactElement {
  const [state, setState] = useState<ToggleState>({ kind: "checking" });
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function check(): Promise<void> {
      const support = VAPID_PUBLIC_KEY ? detectSupport() : "unsupported";
      if (support !== "supported") {
        return setState({ kind: support });
      }
      if (Notification.permission === "denied") {
        return setState({ kind: "blocked" });
      }
      const subscription = await currentSubscription().catch(() => null);
      if (!cancelled) {
        setState({ kind: "ready", isOn: subscription !== null });
      }
    }
    void check();
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle(isOn: boolean): Promise<void> {
    setIsBusy(true);
    setError(null);
    try {
      if (isOn) {
        await turnOff();
        setState({ kind: "ready", isOn: false });
      } else {
        const result = await turnOn();
        if (result === "blocked") {
          setState({ kind: "blocked" });
        } else if (result === "failed") {
          setError("Couldn't turn on notifications. Please try again.");
        } else {
          setState({ kind: "ready", isOn: true });
        }
      }
    } catch (cause) {
      console.error("Changing push notifications failed", cause);
      setError(isOn ? "Couldn't turn off notifications. Please try again." : "Couldn't turn on notifications. Please try again.");
    } finally {
      setIsBusy(false);
    }
  }

  if (state.kind === "checking") {
    return <p className="text-sm text-zinc-500">Checking this browser…</p>;
  }
  if (state.kind === "needs-home-screen") {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        On iPhone and iPad, add LockdIn to your Home Screen first (Share, then Add to Home Screen), open it from
        there, and turn notifications on in its Settings.
      </p>
    );
  }
  if (state.kind === "unsupported") {
    return <p className="text-sm text-zinc-600 dark:text-zinc-400">This browser can&apos;t show notifications from LockdIn.</p>;
  }
  if (state.kind === "blocked") {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Notifications are blocked for LockdIn in this browser. Allow them in the browser&apos;s site settings, then come
        back here.
      </p>
    );
  }

  const { isOn } = state;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm">
          <span id="push-label">Push notifications on this device</span>
          <span id="push-hint" className="block text-xs text-zinc-500">
            Locked In alerts, cheers, streak reminders and the 2-hour check-in. Choose which below.
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          aria-labelledby="push-label"
          aria-describedby="push-hint"
          disabled={isBusy}
          onClick={() => void toggle(isOn)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
            isOn ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block size-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${
              isOn ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
