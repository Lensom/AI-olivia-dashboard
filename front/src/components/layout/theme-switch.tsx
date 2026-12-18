"use client";

import { useEffect, useState } from "react";
import { storedTheme, setTheme, watchSystemTheme, type ThemeChoice } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const CHOICES: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** Light / dark / as the system says, in the account menu. */
export function ThemeSwitch() {
  const t = useT();
  const [choice, setChoice] = useState<ThemeChoice>(() => storedTheme());
  useEffect(() => watchSystemTheme(), []);
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <span className="text-sm text-ink-2">{t("Theme")}</span>
      <div className="flex rounded-full border border-black/10 p-0.5" role="group" aria-label={t("Theme")}>
        {CHOICES.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={choice === c.value}
            onClick={() => {
              setTheme(c.value);
              setChoice(c.value);
            }}
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${choice === c.value ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
          >
            {t(c.label)}
          </button>
        ))}
      </div>
    </div>
  );
}
