import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/ToastProvider";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-playfair",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "The HB Secret Santa 2026 | Hidden Brains",
  description:
    "A little mystery. A little magic. A lot of joy. Hidden Brains internal Secret Santa 2026 wishlist & gift exchange portal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${playfair.variable} ${jakarta.variable}`}>
      <body className="min-h-screen bg-[#FFF8ED] text-[#10221C] antialiased selection:bg-[#D4AF37]/30 selection:text-[#10221C]">
        <a
          href="#main-content"
          className="visually-hidden fixed left-4 top-4 z-[100] rounded-lg bg-[#123C2D] px-4 py-2 text-sm font-semibold text-[#FFF8ED] shadow-lg"
        >
          Skip to main content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
