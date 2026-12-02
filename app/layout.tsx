import { ReloadAfterCache } from "@/components/reload-after-cache";
import { ServiceWorkerRegistration } from "@/components/service-worker-registration";
import { themeBootScript } from "@/lib/theme";
import { productName, productTagline } from "@/lib/product";
import { ThemeSync } from "@/src/components/ui/theme-sync";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  applicationName: productName,
  title: productName,
  description: productTagline,
};

export const viewport: Viewport = {
  themeColor: "#09090b",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="relative flex min-h-full flex-col bg-page text-ink">
        <ThemeSync />
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <ServiceWorkerRegistration />
        <ReloadAfterCache />
        {children}
      </body>
    </html>
  );
}
