/**
 * Browser-side web push helpers, kept pure so they can be tested without a browser.
 * The toggle in components/settings/push-toggle.tsx does the browser work.
 */

/** The VAPID public key (base64url, uncompressed P-256 point) as the bytes subscribe() wants. */
export function applicationServerKey(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface SavedSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

// Keep in step with the push_subscriptions checks in supabase/migrations.
const MAX_ENDPOINT_LENGTH = 1000;
const MAX_P256DH_LENGTH = 200;
const MAX_AUTH_LENGTH = 100;

/** What we store from a browser's PushSubscription.toJSON(), or null if it's unusable. */
export function readSubscription(json: {
  endpoint?: string;
  keys?: Record<string, string>;
}): SavedSubscription | null {
  const endpoint = json.endpoint ?? "";
  const p256dh = json.keys?.p256dh ?? "";
  const auth = json.keys?.auth ?? "";
  if (
    !endpoint.startsWith("https://") ||
    endpoint.length > MAX_ENDPOINT_LENGTH ||
    !p256dh ||
    p256dh.length > MAX_P256DH_LENGTH ||
    !auth ||
    auth.length > MAX_AUTH_LENGTH
  ) {
    return null;
  }
  return { endpoint, p256dh, auth };
}

export type PushSupport = "supported" | "needs-home-screen" | "unsupported";

export interface BrowserFeatures {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  /** iPhone or iPad. */
  isIos: boolean;
  /** Opened from the Home Screen rather than a browser tab. */
  isStandalone: boolean;
}

/**
 * Whether this browser can turn notifications on. iPhones and iPads only allow web push
 * for a site added to the Home Screen and opened from there.
 */
export function pushSupport(features: BrowserFeatures): PushSupport {
  if (features.hasServiceWorker && features.hasPushManager && features.hasNotification) {
    return "supported";
  }
  if (features.isIos && !features.isStandalone) {
    return "needs-home-screen";
  }
  return "unsupported";
}
