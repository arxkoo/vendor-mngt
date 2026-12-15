import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "New Office Tracker",
  description: "Track vendors, jobs, quotations, payments and purchases for the new office.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
