import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ReadSync } from "@/components/ReadSync";
import { getFontSize, getTheme } from "@/lib/prefs";
import "./globals.css";

export const metadata: Metadata = {
  title: "toolmana",
  description: "Personal news reader",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "toolmana",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#18181b",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [theme, fontSize] = await Promise.all([getTheme(), getFontSize()]);
  return (
    <html
      lang="en"
      data-theme={theme === "system" ? undefined : theme}
      style={{
        colorScheme: theme === "system" ? "light dark" : theme,
        fontSize: `${fontSize}px`,
      }}
    >
      <body className="min-h-screen bg-white text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
        <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
          <nav className="mx-auto flex max-w-3xl items-center gap-4 px-4 py-2 text-sm">
            <Link href="/" className="font-semibold">
              toolmana
            </Link>
            <Link
              href="/saved"
              className="text-zinc-600 hover:underline dark:text-zinc-400"
            >
              Saved
            </Link>
            <Link
              href="/settings"
              className="text-zinc-600 hover:underline dark:text-zinc-400"
            >
              Settings
            </Link>
          </nav>
        </header>
        <main className="mx-auto max-w-3xl px-2 py-4 sm:px-4">{children}</main>
        <ReadSync />
      </body>
    </html>
  );
}
