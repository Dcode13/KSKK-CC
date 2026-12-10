"use client";
/* eslint-disable @next/next/no-img-element */
import { useState, useSyncExternalStore } from "react";
import { ArrowRight, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { todayWita } from "@/lib/kskk/workflow";
import { useStore } from "./store";

// Halaman login dibangun statis saat deploy; tahun dibaca di peramban agar tidak tertinggal.
const subscribe = () => () => {};
const useCurrentYear = () =>
  useSyncExternalStore(
    subscribe,
    () => todayWita().slice(0, 4),
    () => null,
  );
export function Login({
  onLogin,
}: {
  onLogin: (email: string, password: string) => Promise<boolean>;
}) {
  const { configured } = useStore();
  const year = useCurrentYear();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(""),
    [password, setPassword] = useState(""),
    [visible, setVisible] = useState(false);
  return (
    <main className="login-v3">
      <section className="login-v3-visual">
        <div className="login-v3-bg" />
        <div className="login-v3-overlay" />
        <div className="login-v3-content">
          <div className="login-v3-brand">
            <img src="/sites/kskk/logo.png" alt="KSKK" />
            <div>
              <strong>
                KSKK<span>.</span>
              </strong>
              <small>COMMAND CENTER</small>
            </div>
          </div>
          <div className="login-v3-copy">
            <div className="login-v3-overline">PEMERINTAH DAERAH{year && ` · ${year}`}</div>
            <h1>
              Kinerja
              <br />
              terpantau.
              <br />
              Keputusan
              <br />
              <em>lebih tepat.</em>
            </h1>
            <p>
              Sistem Pengendalian Kecepatan, Ketepatan
              <br className="login-v3-desktop-break" />
              dan Kinerja Pemerintah Daerah
            </p>
            <div className="login-v3-stats">
              {[
                ["6", "Role Pengguna"],
                ["77", "Submenu Terintegrasi"],
                ["1", "Pusat Kendali"],
              ].map(([n, label]) => (
                <div key={label}>
                  <strong>{n}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <div className="login-v3-features">
              {[
                "Monitoring terintegrasi",
                "Peringatan dini",
                "Keputusan berbasis data",
              ].map((s) => (
                <span key={s}>
                  <CheckCircle2 size={17} />
                  {s}
                </span>
              ))}
            </div>
          </div>
          <div className="login-v3-tagline">
            KEBIJAKAN STRATEGIS KECEPATAN DAN KETEPATAN
          </div>
        </div>
        <img
          className="login-v3-leaders"
          src="/sites/kskk/bupati-wabup.png"
          alt="Bupati dan Wakil Bupati"
        />
      </section>
      <section className="login-v3-form-side">
        <div className="login-v3-form-wrap">
          <header className="login-v3-form-header">
            <span>SELAMAT DATANG KEMBALI</span>
            <h2>KSKK Command Center</h2>
            <p>Kebijakan Strategis Kecepatan dan Ketepatan</p>
          </header>
          <form
            className="login-v3-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await onLogin(name.trim(), password);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              <span>Email</span>
              <input
                type="email"
                placeholder="Masukkan email akun"
                autoComplete="username"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              <span>Password</span>
              <div className="login-v3-password">
                <input
                  placeholder="Masukkan password"
                  autoComplete="current-password"
                  type={visible ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={
                    visible ? "Sembunyikan password" : "Tampilkan password"
                  }
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            <button
              className="login-v3-submit"
              type="submit"
              disabled={busy || !configured}
            >
              <span>{busy ? "MEMERIKSA AKUN…" : "MASUK"}</span>
              <ArrowRight size={20} />
            </button>
          </form>
          <p className="login-v3-note" role={configured ? undefined : "alert"}>
            {configured
              ? "Gunakan akun yang telah diaktifkan administrator. Hak akses mengikuti role dan OPD akun Anda."
              : "Koneksi Supabase belum diatur. Administrator perlu mengisi konfigurasi aplikasi sebelum Anda dapat masuk."}
          </p>
          <div className="login-v3-copyright">© {year} KSKK Command Center</div>
        </div>
      </section>
    </main>
  );
}
