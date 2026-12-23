/* Service worker: Web Push only. It caches nothing and intercepts no fetch. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ includeUncontrolled: true, type: "window" });
      const visible = windows.some((w) => w.visibilityState === "visible");

      // Always shown: a push that displays nothing gets the subscription
      // revoked (and iOS requires it). Silent when the visitor is already
      // looking at the site, where the in-page pop-up below speaks instead.
      await self.registration.showNotification(data.title || "Para d'Hiver", {
        badge: "/favicon-96x96.png",
        body: data.body || "",
        data: { url: data.url || "/" },
        icon: "/web-app-manifest-192x192.png",
        silent: visible,
        tag: data.tag || undefined,
      });

      // Open pages (see components/notifications/PushPopup) pop it up in-page
      // and refresh whatever they show.
      for (const w of windows) {
        w.postMessage({ body: data.body, tag: data.tag, title: data.title, type: "pdh-push", url: data.url });
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ includeUncontrolled: true, type: "window" }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client && client.url === target) return client.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});

// The browser can invalidate a subscription on its own (key rotation, storage
// cleanup). Re-subscribe with the same key and tell the server to move the old
// row to the new endpoint; the server keeps its audience and email, which this
// worker does not know.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const old = event.oldSubscription;
      const key = old && old.options && old.options.applicationServerKey;
      const sub =
        event.newSubscription ||
        (key ? await self.registration.pushManager.subscribe({ applicationServerKey: key, userVisibleOnly: true }) : null);
      if (!sub || !old) return;

      const json = sub.toJSON();
      await fetch("/api/push/renew", {
        body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys, oldEndpoint: old.endpoint }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
    })().catch(() => {}),
  );
});
