import type { Metadata } from "next";
import "@fontsource/inter";
import "@/styles/globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "TestRank V2",
  description: "High-integrity online assessment & evaluation platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-surface-canvas text-slate-900 font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
