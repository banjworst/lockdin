// Sends a web push message to every browser where a user turned notifications on.
//
// Called only by the database (private.send_push, through pg_net), never by browsers:
// the request must carry the shared secret in x-push-secret. Body:
//   { "user_id": "<uuid>", "payload": { "title", "body", "url", "tag" } }
// The payload is encrypted to each browser and shown by public/sw.js. Subscriptions the
// push service reports as gone (the person revoked permission, or the browser dropped it)
// are deleted.
//
// Secrets (`supabase secrets set`, or supabase/functions/.env locally; never in the repo):
//   PUSH_SEND_SECRET   same value as the push_send_secret in Vault
//   VAPID_KEYS         JSON {"publicKey": JWK, "privateKey": JWK}; the browser gets the
//                      public half as NEXT_PUBLIC_VAPID_PUBLIC_KEY
//   VAPID_SUBJECT      contact the push services can use, e.g. the site's https URL
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import * as webpush from "jsr:@negrel/webpush@0.5.0";
import { createClient } from "jsr:@supabase/supabase-js@2";

interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

interface SendRequest {
  user_id: string;
  payload: PushPayload;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** How long a push service keeps trying to deliver: the check-in matters for about an hour. */
const TTL_SECONDS = 60 * 60;

function readRequest(value: unknown): SendRequest | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { user_id: userId, payload } = value as Record<string, unknown>;
  if (typeof userId !== "string" || !UUID.test(userId) || typeof payload !== "object" || payload === null) {
    return null;
  }
  const { title, body, url, tag } = payload as Record<string, unknown>;
  if (
    typeof title !== "string" ||
    typeof body !== "string" ||
    typeof url !== "string" ||
    typeof tag !== "string" ||
    // Only paths on this site, so a notification can't send someone elsewhere.
    !url.startsWith("/") ||
    url.startsWith("//")
  ) {
    return null;
  }
  return { user_id: userId, payload: { title, body, url, tag } };
}

/** Compares secrets without leaking how much of a guess was right. */
function sameSecret(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const sendSecret = Deno.env.get("PUSH_SEND_SECRET") ?? "";
const vapidKeysJson = Deno.env.get("VAPID_KEYS") ?? "";
const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "";

let appServer: Promise<webpush.ApplicationServer> | null = null;
function getAppServer(): Promise<webpush.ApplicationServer> {
  appServer ??= webpush
    .importVapidKeys(JSON.parse(vapidKeysJson), { extractable: false })
    .then((vapidKeys) => webpush.ApplicationServer.new({ contactInformation: vapidSubject, vapidKeys }));
  return appServer;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return json(405, { error: "POST only" });
  }
  if (!sendSecret || !vapidKeysJson || !vapidSubject) {
    console.error("send-push is missing PUSH_SEND_SECRET, VAPID_KEYS, or VAPID_SUBJECT");
    return json(500, { error: "not configured" });
  }
  if (!sameSecret(req.headers.get("x-push-secret") ?? "", sendSecret)) {
    return json(401, { error: "unauthorized" });
  }

  const request = readRequest(await req.json().catch(() => null));
  if (!request) {
    return json(400, { error: "expected { user_id, payload: { title, body, url, tag } }" });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: subscriptions, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", request.user_id);
  if (error) {
    console.error(`Loading push subscriptions failed: ${error.message}`);
    return json(500, { error: "could not load subscriptions" });
  }

  const server = await getAppServer();
  const message = JSON.stringify(request.payload);
  let sent = 0;
  const gone: string[] = [];
  await Promise.all(
    (subscriptions ?? []).map(async (row) => {
      try {
        await server
          .subscribe({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } })
          .pushTextMessage(message, { ttl: TTL_SECONDS });
        sent++;
      } catch (err) {
        if (err instanceof webpush.PushMessageError && err.isGone()) {
          gone.push(row.id);
        } else {
          // The endpoint is the browser's push address, not personal data, but keep logs short.
          console.error(`Push to ${new URL(row.endpoint).host} failed: ${String(err)}`);
        }
      }
    }),
  );

  if (gone.length > 0) {
    await supabase.from("push_subscriptions").delete().in("id", gone);
  }
  return json(200, { sent, removed: gone.length });
});
