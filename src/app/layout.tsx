import type { Metadata } from "next";
import { Geist, Geist_Mono, Dancing_Script, Sansita } from "next/font/google";
import "./globals.css";
import { FeedbackPopupProvider } from "@/components/ui/FeedbackPopupProvider";
import next from "next";
import { subscribe } from "diagnostics_channel";
import { listenerCount } from "process";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const dancingScript = Dancing_Script({
  variable: "--font-signature",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: "K.S. Trenchco Portal",
  description: "Subcontractor onboarding, compliance vault, bidding, and field operations",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${dancingScript.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 min-h-screen overflow-x-hidden">
        <FeedbackPopupProvider>{children}</FeedbackPopupProvider>
      </body>
    </html>
  );
}
