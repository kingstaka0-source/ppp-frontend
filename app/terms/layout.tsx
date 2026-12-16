import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Terms of Service | TuneReach",
  description: "Read the terms and conditions for using the TuneReach music promotion platform.",
  alternates: {
    canonical: "https://www.tunereach.app/terms",
  },
};

export default function PublicSeoLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
