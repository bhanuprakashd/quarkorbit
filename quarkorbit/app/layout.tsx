import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "QuarkOrbit | AI for Space & Science",
  description: "Advancing humanity's understanding of the universe through open AI research and tools for aerospace, astronomy, cosmology, quantum mechanics, communications, and space technology.",
  keywords: ["AI", "space", "aerospace", "astronomy", "cosmology", "quantum", "non-profit", "research"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Header />
        <main style={{ minHeight: '100vh' }}>
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
