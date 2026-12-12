import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Skyfix: rescue a cancelled flight",
  description: "An AI agent that reads your flight cancellation, finds a way out, and drafts everything for you to approve.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
