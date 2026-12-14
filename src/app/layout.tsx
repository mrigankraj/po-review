import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PO review",
  description: "Check purchase orders against the approved quote.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
