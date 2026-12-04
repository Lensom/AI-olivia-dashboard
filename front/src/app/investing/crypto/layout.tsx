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
              <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#8f8676]">{t("Investing")}</p>
              <h1 className="mt-1.5 text-3xl font-semibold text-[#1f1c17]">{t("Crypto")}</h1>
              <p className="mt-1.5 max-w-2xl text-sm text-[#655d51]">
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
