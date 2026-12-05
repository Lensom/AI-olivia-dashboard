"use client";

import Link from "next/link";
import { RequireAuth } from "@/components/auth/require-auth";
import { investingPageStack, investingToolbarBtn } from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";
import { CryptoProvider } from "@/state/crypto-store";

export default function CryptoLayout({ children }: { children: React.ReactNode }) {
  const t = useT();

  return (
    <CryptoProvider>
      <RequireAuth>
        <div className={investingPageStack}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-3xl font-semibold text-ink">{t("Crypto")}</h1>
              <p className="mt-1.5 max-w-2xl text-sm text-muted">
                {t("Your buys, what the coins are worth now, and where the next deposit should go.")}
              </p>
            </div>
            <Link href="/investing" className={investingToolbarBtn}>
              {t("Back to Investing")}
            </Link>
          </div>
          {children}
        </div>
      </RequireAuth>
    </CryptoProvider>
  );
}
