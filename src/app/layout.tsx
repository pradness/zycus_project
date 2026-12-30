import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Zycus ClauseGuard — AI Contract Redlining Agent",
  description:
    "Multi-agent contract redlining workbench with editable playbook lookup, deterministic rule validation, surgical tracked-changes diffs, and explicit HITL uncertainty gating.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased bg-[#F8FAFC] text-slate-900 min-h-screen selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
