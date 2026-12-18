import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/layout/app-shell";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// maximumScale stops iOS Safari zooming in when you tap a text field with small text. iOS still lets you
// pinch-zoom (it ignores this for that), so userScalable stays as it is.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  // The browser bar and the installed app's status bar match the page, light or dark.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ea" },
    { media: "(prefers-color-scheme: dark)", color: "#141210" },
  ],
};

export const metadata: Metadata = {
  title: "Olivia — Personal Dashboard",
  description: "Net worth, stocks and crypto, plus your film, series and anime ratings — in one place.",
  // Added to an iPhone's home screen, it opens full screen with this icon (Android reads app/manifest.ts).
  appleWebApp: { capable: true, title: "Olivia", statusBarStyle: "default" },
  icons: { apple: "/icons/180" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The theme script may add .dark before React loads, so <html>'s class can differ from the server's.
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
