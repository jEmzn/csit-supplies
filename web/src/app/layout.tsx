import { LAYOUT_TEXT } from "@/constants/layout";
import type { Metadata, Viewport } from "next";
import { Sarabun } from "next/font/google";
import "./globals.css";
import { Providers } from "@/providers/Providers";

const sarabun = Sarabun({
  variable: "--font-sarabun",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const THEME_COLORS = {
  purple: "#26164f",
  orange: "#ff8b4a",
} as const;
const ACTIVE_THEME: keyof typeof THEME_COLORS = "purple";

export const metadata: Metadata = {
  title: LAYOUT_TEXT.pageTitle,
  description: LAYOUT_TEXT.pageDescription,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: THEME_COLORS[ACTIVE_THEME],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={sarabun.variable} data-theme={ACTIVE_THEME}>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-70 focus:rounded-md focus:bg-accent-500 focus:px-3 focus:py-2 focus:font-semibold focus:text-primary-900"
        >
          {LAYOUT_TEXT.skipToMain}
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
