/*
 * The service worker (public/sw.js), which lets the installed app open offline with the data it loaded last.
 * Only in production builds: in `next dev` it would serve stale code around hot reloads.
 */

export function registerServiceWorker() {
  if (process.env.NODE_ENV !== "production" || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.register("/sw.js").catch(() => {});
}

/** Empties the offline copy of your data (logout, login), so another account never sees it. */
export function clearOfflineData() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.controller?.postMessage({ type: "clear-data" });
  // Also when no worker controls the page yet: the cache is the same one.
  if (typeof caches !== "undefined") void caches.delete("olivia-data").catch(() => {});
}
