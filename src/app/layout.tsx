/*
What this file does: Defines the root HTML shell and installs the global app providers.
What calls it: Every route in the application.
What it calls: AppProviders and the global stylesheet.
Junior gotcha: Forgetting the providers here would make React Query hooks fail in every child page.
*/

import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Serif } from "next/font/google";
import type { ReactNode } from "react";
import { AppProviders } from "@/components/providers/AppProviders";
import "./globals.css";

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans"
});

const serif = IBM_Plex_Serif({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-serif"
});

export const metadata: Metadata = {
  title: "EOR Operations Platform",
  description: "Learning project for global employment operations, compliance, and tenant-safe workflows."
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${serif.variable} bg-ink-50 font-sans text-ink-900 antialiased`}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
