import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { ServiceWorkerRegister } from "@/components/sw-register";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Infoswap — Dein persönlicher Clipboard-Austausch",
  description:
    "Tausche Texte, Dateien und Bilder zwischen deinen Geräten aus. Verschlüsselt, selbst gehostet, DSGVO-konform.",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

/**
 * Every route renders per request.
 *
 * Required by the nonce-based CSP in src/middleware.ts: a prerendered shell is
 * baked at build time and cannot carry a per-request nonce. Left static, the
 * pages that Next.js happily prerenders — /login above all — shipped 18 script
 * tags with no nonce against a policy that forbids inline scripts, so the
 * browser blocked all of them and the login page did not work at all. Verified
 * against a production build before and after.
 *
 * The cost is small here: no CDN, one container, and the affected pages are the
 * login form and two legal pages.
 */
export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="de" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider>
          {children}
          <ServiceWorkerRegister />
          <Toaster
            position="top-right"
            richColors
            closeButton
            toastOptions={{ duration: 3000 }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
