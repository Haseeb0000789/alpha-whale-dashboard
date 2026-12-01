// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import { DashboardSocketProvider } from "@/context/DashboardSocketContext";
import { ToastProvider } from "@/components/ui/Toast";
import { MotionProvider } from "@/components/ui/Segmented";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Alpha Terminal | Spot & Order Book Trading Terminal",
  description:
    "Real-time cryptocurrency breakout signals, Smart Money Concepts, and whale bid wall tracking.",
};

export const viewport: Viewport = {
  themeColor: "#0B0E11",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${geistMono.variable}`}
    >
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <DashboardSocketProvider>
          <MotionProvider>
            <ToastProvider>
              {/* Sticky Global Navigation Bar */}
              <Navbar />

              {/* Main Route View */}
              <div className="relative">{children}</div>
            </ToastProvider>
          </MotionProvider>
        </DashboardSocketProvider>
      </body>
    </html>
  );
}
