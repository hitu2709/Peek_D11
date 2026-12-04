import type { Metadata, Viewport } from "next";
import { Fira_Sans, Fira_Sans_Condensed } from "next/font/google";
import "./globals.css";

const fira = Fira_Sans({ variable: "--font-fira", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const firaCondensed = Fira_Sans_Condensed({ variable: "--font-fira-condensed", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  title: "Peek: know exactly when to look",
  description:
    "Can't watch the match? Tell Peek in your own words when to ping you. It watches every ball, scores the tension with a model trained on 2,190 real T20s, and taps you only when it matters.",
};

export const viewport: Viewport = {
  themeColor: "#eceff4",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fira.variable} ${firaCondensed.variable} h-full antialiased`}>
      <body className="app-bg min-h-full">{children}</body>
    </html>
  );
}
