import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { BRANDING } from "@/lib/branding";
import "./globals.css";

// Plus Jakarta Sans dipilih karena dirancang untuk identitas kota Jakarta
// dan tetap terbaca di layar HP murah di bawah sinar matahari.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: `${BRANDING.productName} | ${BRANDING.productLongName}`,
  description: BRANDING.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${jakarta.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
