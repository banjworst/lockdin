// LockdIn service worker: shows web push notifications and opens the app when one is
// tapped. Registered by the notifications toggle in Settings (components/settings/
// push-toggle.tsx), only after the person turns notifications on.
//
// A push carries JSON from the send-push Edge Function: { title, body, url, tag }.
// Kept dependency-free and small on purpose: it does nothing else (no caching).

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Not JSON: fall back to the defaults below.
  }
  const title = typeof message.title === "string" ? message.title : "LockdIn";
  // Only paths on this site.
  const url = typeof message.url === "string" && message.url.startsWith("/") && !message.url.startsWith("//") ? message.url : "/dashboard";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof message.body === "string" ? message.body : "",
      // The same tag replaces an older notification instead of stacking another.
      tag: typeof message.tag === "string" ? message.tag : undefined,
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? "/dashboard", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Reuse an open LockdIn tab if there is one.
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        if ("navigate" in open) {
          await open.navigate(target);
        }
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
