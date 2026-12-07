"use client";

import { useEffect, useState, type ReactElement } from "react";
import { createClient } from "@/lib/supabase/client";
import { applicationServerKey, pushSupport, readSubscription, type PushSupport } from "@/lib/push/subscription";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const SERVICE_WORKER_URL = "/sw.js";

type ToggleState =
  | { kind: "checking" }
  | { kind: "needs-home-screen" }
  | { kind: "unsupported" }
  | { kind: "blocked" }
  | { kind: "ready"; isOn: boolean };

function detectSupport(): PushSupport {
  const nav = navigator as Navigator & { standalone?: boolean };
  return pushSupport({
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
    isIos: /iPhone|iPad|iPod/.test(navigator.userAgent),
    isStandalone: nav.standalone === true || window.matchMedia("(display-mode: standalone)").matches,
  });
}

/** This browser's subscription, if it has one and it's saved for the signed-in user. */
async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) {
    return null;
  }
  // Row-level security returns the row only if it's this user's.
  const { data } = await createClient()
    .from("push_subscriptions")
    .select("id")
    .eq("endpoint", subscription.endpoint)
    .maybeSingle();
  return data ? subscription : null;
}

async function turnOn(): Promise<"on" | "blocked" | "failed"> {
  // The browser's permission prompt: only ever here, after the person flips the switch.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return permission === "denied" ? "blocked" : "failed";
  }
  const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL);
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey(VAPID_PUBLIC_KEY),
    }));
  const saved = readSubscription(subscription.toJSON());
  if (!saved) {
    return "failed";
  }
  const { error } = await createClient().rpc("save_push_subscription", {
    p_endpoint: saved.endpoint,
    p_p256dh: saved.p256dh,
    p_auth: saved.auth,
  });
  return error ? "failed" : "on";
}

async function turnOff(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) {
    return;
  }
  await createClient().from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
}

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
            For now: a reminder when your timer pauses at 2 hours.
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
