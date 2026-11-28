import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "../src/app/theme/tokens.css";

export const metadata: Metadata = {
  title: "Heard",
  description: "Heard helps people who cannot speak easily join a conversation, choosing every word that is spoken. Your words, your choice, your voice.",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#101418",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
