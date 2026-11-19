import type { Metadata } from "next";
import { PwaRegistration } from "./ui/pwa";
import "./globals.css";

export const metadata: Metadata = {
  title: "afterhours — anonymous conversations",
  description: "Real conversations. No names attached.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Afterhours" },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col"><PwaRegistration />{children}</body>
    </html>
  );
}
