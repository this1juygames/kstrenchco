import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Dancing_Script } from "next/font/google";
import "./globals.css";
import { FeedbackPopupProvider } from "@/components/ui/FeedbackPopupProvider";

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
  title: "K.S Trenchco Command Portal",
  description: "Internal operations, jobs, and crew management.",
  openGraph: {
    title: "K.S Trenchco Command Portal",
    description: "Internal operations, jobs, and crew management.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "K.S Trenchco Command Portal",
    description: "Internal operations, jobs, and crew management.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${dancingScript.variable} h-full antialiased`}
    >
      <body className="flex flex-col min-h-[100dvh] w-full overflow-x-hidden bg-slate-50 text-slate-900">
        <FeedbackPopupProvider>{children}</FeedbackPopupProvider>
      </body>
    </html>
  );
}
