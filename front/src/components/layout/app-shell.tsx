import { ReactNode } from "react";
import { Footer } from "./footer";
import { Header } from "./header";
import { ScrollActiveTab } from "./scroll-active-tab";
import { StackTableLabels } from "./stack-table-labels";
import { UndoToast } from "./undo-toast";
import { OfflineBanner } from "./offline-banner";
import { Sidebar } from "./sidebar";
import { SkipLink } from "./skip-link";
import { VersionConflictBanner } from "./version-conflict-banner";
import { AssistantChat } from "@/features/assistant/assistant-chat";
import { AuthProvider, SessionScope } from "@/state/auth-store";
import { CategoriesProvider } from "@/state/categories-store";
import { BrokerProvider } from "@/state/broker-store";
import { InvestingProvider } from "@/state/investing-store";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AuthProvider>
        <SessionScope>
          <CategoriesProvider>
            <InvestingProvider>
              <SkipLink />
              <OfflineBanner />
              {/* Inside the providers: the mobile menu shows the category tree, and search finds your tickers. */}
              <Header />
              <BrokerProvider>
                <div className="mx-auto flex w-full max-w-[1760px] flex-1 gap-5 px-4 py-7 md:px-5 md:py-8">
                  <Sidebar />
                  <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">{children}</main>
                  <ScrollActiveTab />
                  <StackTableLabels />
                </div>
                <AssistantChat />
                <VersionConflictBanner />
                <UndoToast />
              </BrokerProvider>
            </InvestingProvider>
          </CategoriesProvider>
        </SessionScope>
        <Footer />
      </AuthProvider>
    </div>
  );
}
