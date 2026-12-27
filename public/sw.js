self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

// 푸시 알림 표시
self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "모두의카풀", {
      body: d.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: d.tag || undefined,
      renotify: !!d.tag,
      image: d.image || undefined,
      data: { url: d.url || "/", lid: d.lid || "" },
    })
  );
});

// 알림을 누르면 열려 있는 창으로 가거나 새로 연다.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const lid = e.notification.data && e.notification.data.lid;
  if (lid) e.waitUntil(fetch("/api/push/click", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: lid }), keepalive: true }).catch(() => {}));
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (new URL(c.url).origin === self.location.origin && "focus" in c) {
          c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
