import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Halaman tidak ditemukan · KSKK Command Center",
};

/** Halaman 404 untuk modul yang tidak dikenal dan URL yang tidak ada. */
export default function NotFound() {
  return (
    <main className="not-found">
      <strong>404</strong>
      <h1>Halaman tidak ditemukan</h1>
      <p>Alamat yang Anda buka tidak tersedia atau telah dipindahkan.</p>
      <Link className="btn primary" href="/dashboard">
        Kembali ke Dasbor
      </Link>
    </main>
  );
}
