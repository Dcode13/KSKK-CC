import type { Metadata } from "next";
import "./globals.css";
import { Store } from "@/components/sites/kskk/store";
export const metadata: Metadata = {
  title: "KSKK Command Center",
  description:
    "Sistem Pengendalian Kecepatan, Ketepatan dan Kinerja Pemerintah Daerah",
  icons: { icon: "/sites/kskk/logo.png" },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>
        <Store>{children}</Store>
      </body>
    </html>
  );
}
