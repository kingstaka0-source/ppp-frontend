import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "TuneReach Pricing | Music Promotion Plans",
  description: "Explore TuneReach plans for independent artists and manage your playlist pitching and music promotion.",
  alternates: {
    canonical: "https://www.tunereach.app/pricing",
  },
};

export default function PublicSeoLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
