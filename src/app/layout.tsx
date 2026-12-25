import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "ReelScheduler",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/app-icon-192.png", apple: "/app-icon-192.png" },
  appleWebApp: { capable: true, title: "postaAi", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#0f172a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}