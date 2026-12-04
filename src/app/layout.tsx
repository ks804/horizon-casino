import type { Metadata } from "next";
import {
  Cormorant_Garamond,
  Manrope,
  IBM_Plex_Mono,
  Noto_Serif_KR,
} from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

const serifEn = Cormorant_Garamond({
  variable: "--font-serif-en-src",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const sansLatin = Manrope({
  variable: "--font-sans-latin-src",
  subsets: ["latin"],
  weight: ["400", "600"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-mono-src",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const serifKo = Noto_Serif_KR({
  variable: "--font-serif-ko-src",
  subsets: ["latin"],
  weight: ["400", "500"],
  preload: false,
});

const pretendard = localFont({
  variable: "--font-pretendard-src",
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  weight: "45 920",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HORIZON",
  description: "가상 칩으로 즐기는 놀이. 실제 돈은 오가지 않아요.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${serifEn.variable} ${sansLatin.variable} ${mono.variable} ${serifKo.variable} ${pretendard.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
