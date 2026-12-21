import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Platforma Usług ND",
  description: "Znajdź sprawdzone usługi lokalne i zarządzaj działalnością nierejestrowaną",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl">
      <body className="bg-neutral-50 text-neutral-900 antialiased">
        <Navbar />
        {children}
      </body>
    </html>
  );
}