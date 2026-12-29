// Shows a message from lunch while it's closed, and opens the page it's about. It keeps nothing and never touches what the app loads.
addEventListener("install", () => skipWaiting());
addEventListener("activate", e => e.waitUntil(clients.claim()));
const pages = () => clients.matchAll({ type: "window", includeUncontrolled: true });
addEventListener("push", e => e.waitUntil(pages().then(all => {
  if (all.some(c => c.visibilityState === "visible")) return; // the page says it itself
  const { title, body, url } = e.data.json();
  return registration.showNotification(title, { body, icon: "/logos/" + (url.endsWith("xlm") ? "xlm" : "btc") + ".png", tag: title, data: url });
})));
addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(pages().then(([open]) => (open ? open.focus().then(c => c.navigate(e.notification.data)) : clients.openWindow(e.notification.data)))); });
