import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Privacy Policy | TuneReach",
  description: "Learn how TuneReach handles personal information and protects your privacy.",
  alternates: {
    canonical: "https://www.tunereach.app/privacy",
  },
};

export default function PublicSeoLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
