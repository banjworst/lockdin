"use client";

import { useEffect, useState, type ReactElement } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { detectSupport, turnOn, VAPID_PUBLIC_KEY } from "@/lib/push/browser";

/** Set once someone answers, so the card never asks again on this browser. */
const ANSWERED_KEY = "lockdin:push-prompt-answered";

type PromptState = "hidden" | "asking" | "busy" | "on" | "failed";

/**
 * Asks, in our own words, before the browser's permission prompt: shown after a finished
 * session, only while this browser hasn't been asked yet. Settings keeps the full switch.
 */
export function PushPrompt(): ReactElement | null {
  const [state, setState] = useState<PromptState>("hidden");

  useEffect(() => {
    const canAsk =
      VAPID_PUBLIC_KEY !== "" &&
      detectSupport() === "supported" &&
      Notification.permission === "default" &&
      window.localStorage.getItem(ANSWERED_KEY) === null;
    if (canAsk) {
      // Reads browser-only state, so it can only be decided after mounting.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState("asking");
    }
  }, []);

  function answer(): void {
    window.localStorage.setItem(ANSWERED_KEY, new Date().toISOString());
  }

  async function accept(): Promise<void> {
    answer();
    setState("busy");
    try {
      const result = await turnOn();
      setState(result === "on" ? "on" : result === "blocked" ? "hidden" : "failed");
    } catch (cause) {
      console.error("Turning on push notifications failed", cause);
      setState("failed");
    }
  }

  if (state === "hidden") {
    return null;
  }
  if (state === "on") {
    return (
      <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
        Notifications are on. Choose which ones in Settings.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-3 text-left dark:border-zinc-800">
      <p className="text-sm font-medium">Know when friends are Locked In</p>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Get a notification when a group mate or friend starts a session, when someone cheers yours, and before a streak
        ends.
      </p>
      {state === "failed" ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          Couldn&apos;t turn on notifications. You can try again in Settings.
        </p>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={state === "busy"}
            onClick={() => void accept()}
            className={buttonClass("primary", "sm")}
          >
            {state === "busy" ? "Turning on…" : "Turn on notifications"}
          </button>
          <button
            type="button"
            onClick={() => {
              answer();
              setState("hidden");
            }}
            className={buttonClass("secondary", "sm")}
          >
            Not now
          </button>
        </div>
      )}
    </div>
  );
}
