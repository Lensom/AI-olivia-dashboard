"use client";

import { useEffect, useState } from "react";
import { OFFLINE_COPY_EVENT } from "@/lib/api";
import { registerServiceWorker } from "@/lib/pwa";
import { useT } from "@/lib/i18n";

/**
 * Says the app is offline: the page shows what was loaded last (public/sw.js) and changes won't save. Shown when the
 * browser goes offline or an answer comes from the offline copy; back online, it goes. Also registers the worker.
 */
export function OfflineBanner() {
  const t = useT();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    registerServiceWorker();
    const off = () => setOffline(true);
    const on = () => setOffline(false);
    if (!navigator.onLine) off();
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    window.addEventListener(OFFLINE_COPY_EVENT, off);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
      window.removeEventListener(OFFLINE_COPY_EVENT, off);
    };
  }, []);

  if (!offline) return null;
  return (
    <div role="status" className="sticky top-0 z-30 bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      {t("You're offline: this is what was loaded last, and changes won't be saved.")}
    </div>
  );
}
