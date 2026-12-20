import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { GoogleAnalytics } from "@next/third-parties/google";
import { ClerkProvider } from "@clerk/nextjs";
import CampaignAttributionConsent from "./components/CampaignAttributionConsent";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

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