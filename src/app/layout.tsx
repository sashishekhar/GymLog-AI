import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import { Providers } from "./providers";
import { SwRegister } from "@/components/common/sw-register";
import { FloatingNav } from "@/components/navigation/floating-nav";
import {
  MobileNav,
  MobileNavProvider,
} from "@/components/navigation/mobile-nav";
import { LandingGuard } from "@/components/navigation/landing-guard";
import { ToastProvider } from "@/components/ui/toast";
import { SetOutboxSync } from "@/components/workouts/set-outbox-sync";
import { ExerciseInfoProvider } from "@/components/exercises/exercise-info";
import { DemoBanner } from "@/components/demo/demo-banner";
import { Analytics } from "@vercel/analytics/next";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GymLog AI",
  description: "Your AI-powered fitness companion.",
  manifest: "/manifest.webmanifest",
  other: {
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "default",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning>
        <head>
          <meta name="theme-color" content="#0a0c10" />
          <link rel="apple-touch-icon" href="/icon-192.png" />
        </head>
        <body
          className={`${inter.variable} ${spaceGrotesk.variable} font-sans antialiased`}
        >
          <Providers>
            <ToastProvider>
              <MobileNavProvider>
                {/* Demo mode strip — renders nothing outside a demo. */}
                <LandingGuard>
                  <DemoBanner />
                  {/* Sends sets logged offline that never reached the server. */}
                  <SetOutboxSync />
                </LandingGuard>
                {/* The "How to" sheet: any screen can open it for an exercise. */}
                <ExerciseInfoProvider>{children}</ExerciseInfoProvider>
                <LandingGuard>
                  <FloatingNav />
                  <MobileNav />
                </LandingGuard>
              </MobileNavProvider>
            </ToastProvider>
          </Providers>
          <SwRegister />
        </body>
      </html>
      <Analytics />
    </ClerkProvider>
  );
}
