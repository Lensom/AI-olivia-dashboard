"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { dismissUndo, getUndo, subscribeUndo, takeUndo } from "@/lib/undo";
import { useT } from "@/lib/i18n";

/** The "Deleted · Undo" toast (lib/undo.ts). Leaving the page withdraws it: the undo belongs to what you were looking at. */
export function UndoToast() {
  const t = useT();
  const offer = useSyncExternalStore(subscribeUndo, getUndo, () => null);
  const pathname = usePathname();

  useEffect(() => {
    dismissUndo();
  }, [pathname]);

  if (!offer) return null;
  return (
    <div
      role="status"
      className="sheet-up fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-paper shadow-float"
    >
      <span className="min-w-0 truncate">{offer.text}</span>
      <button type="button" onClick={takeUndo} className="shrink-0 rounded-full px-2 py-0.5 font-semibold text-accent-light active:bg-white/10">
        {t("Undo")}
      </button>
    </div>
  );
}
