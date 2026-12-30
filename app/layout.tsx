import type { Metadata } from "next";
import { GeistSans as geistSans } from "geist/font/sans";
import { GeistMono as geistMono } from "geist/font/mono";
import "./globals.css";
import { GoogleAnalytics } from "@next/third-parties/google";
import { ClerkProvider } from "@clerk/nextjs";
import CampaignAttributionConsent from "./components/CampaignAttributionConsent";






export const metadata: Metadata = {
  metadataBase: new URL("https://www.tunereach.app"),

  title: "TuneReach | Smart Playlist Promotion",
  description:
    "Find playlist opportunities, generate personalized pitches, automate curator outreach and grow your Spotify career.",

  keywords: [
    "Spotify",
    "Playlist Promotion",
    "AI",
    "Music Marketing",
    "Curators",
    "Playlist Pitching",
    "TuneReach",
  ],

  authors: [{ name: "TuneReach" }],

  icons: {
    icon: "/brand/favicon.ico",
    shortcut: "/brand/favicon.ico",
    apple: "/brand/apple-touch-icon.png",
  },

  manifest: "/manifest.webmanifest",

  openGraph: {
    title: "TuneReach | Smart Playlist Promotion",
    description: "Grow your Spotify career using smart playlist pitching.",
    url: "https://www.tunereach.app/",
    siteName: "TuneReach",
    images: [
      {
        url: "/brand/og-image.png",
        width: 1200,
        height: 630,
        alt: "TuneReach AI Playlist Promotion",
      },
    ],
    locale: "en_US",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: "TuneReach | Smart Playlist Promotion",
    description: "Grow your Spotify career using smart playlist pitching.",
    images: ["/brand/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body
          className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        >
          <CampaignAttributionConsent />
              {children}
          <GoogleAnalytics gaId="G-BNEQ9LMQ3N" />
        </body>
      </html>
    </ClerkProvider>
  );
}