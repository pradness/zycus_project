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
  title: "Zycus ClauseGuard — Contract Redlining Workbench",
  description:
    "Enterprise contract redlining platform with editable playbook validation, live multi-agent trace, slide-by-slide HITL review, and tracked Word exports.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased bg-[#F5F5F3] text-zinc-900 h-dvh overflow-hidden selection:bg-[#0F2942]/15 selection:text-[#0F2942]">
        {children}
      </body>
    </html>
  );
}
