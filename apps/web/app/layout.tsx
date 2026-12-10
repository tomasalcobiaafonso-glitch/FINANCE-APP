import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Finanças Casal", description: "Gestão financeira pessoal e patrimonial do casal" };
export const viewport: Viewport = { themeColor: "#f7f7f5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT">
      <body className="antialiased">{children}</body>
    </html>
  );
}
