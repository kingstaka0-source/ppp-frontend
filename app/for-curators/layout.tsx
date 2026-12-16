import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "TuneReach for Playlist Curators | Discover Independent Music",
  description: "Discover independent artists, receive music submissions and organize your playlist review workflow with TuneReach.",
  alternates: {
    canonical: "https://www.tunereach.app/for-curators",
  },
};

export default function PublicSeoLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
