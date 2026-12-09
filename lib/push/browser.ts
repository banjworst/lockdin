// Web push in this browser: support checks, and subscribing or unsubscribing the signed-in
// user. Client-only (it uses navigator and window). Used by Settings and the pre-prompt.
import { createClient } from "@/lib/supabase/client";
import { applicationServerKey, pushSupport, readSubscription, type PushSupport } from "./subscription";

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const SERVICE_WORKER_URL = "/sw.js";

export function detectSupport(): PushSupport {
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
export async function currentSubscription(): Promise<PushSubscription | null> {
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

export async function turnOn(): Promise<"on" | "blocked" | "failed"> {
  // The browser's permission prompt: only ever here, after the person asks for it
  // (the Settings switch, or "Turn on notifications" after a session).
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

export async function turnOff(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) {
    return;
  }
  await createClient().from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
}
