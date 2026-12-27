"use client";
import Image from "next/image";
import { useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, CheckCircle2, ChevronDown, Eye, EyeOff } from "lucide-react";
import { todayWita } from "@/lib/kskk/workflow";
import { DemoAccountSelect } from "./demo-account-select";
import organizations from "./opd.json";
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
  const { configured, demoLogin } = useStore();
  const year = useCurrentYear();
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState("");
  const [email, setEmail] = useState("");
  const passwordInput = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  return (
    <main className="login-v3">
      <section className="login-v3-visual">
        <Image
          src="/sites/kskk/background.png"
          fill
          loading="eager"
          sizes="(max-width: 820px) 100vw, 56vw"
          alt=""
          className="login-v3-bg"
        />
        <div className="login-v3-overlay" />
        <div className="login-v3-content">
          <div className="login-v3-brand">
            <Image width={60} height={60} src="/sites/kskk/logo.png" alt="KSKK" />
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
                [String(organizations.length), "Perangkat Daerah"],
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
                "Pemantauan terintegrasi",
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
        <Image
          width={1366}
          height={1152}
          loading="eager"
          sizes="(max-width: 820px) 46vw, 35vw"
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
                await onLogin(email.trim(), password);
              } finally {
                setBusy(false);
              }
            }}
          >
            {demoLogin && (
              <label className="login-v3-quick">
                <span>Login cepat</span>
                <DemoAccountSelect
                  label="Login cepat"
                  placeholder="Pilih akun demo"
                  value={demo}
                  disabled={busy || !configured}
                  onSelect={(email, password) => {
                    setDemo(email.split("@")[0]);
                    setEmail(email);
                    setPassword(password);
                    setVisible(false);
                    if (email && !password) passwordInput.current?.focus();
                  }}
                />
                <ChevronDown size={19} aria-hidden="true" />
              </label>
            )}
            <label>
              <span>Email</span>
              <input
                type="email"
                placeholder="Masukkan email akun"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => {
                  setDemo("");
                  setEmail(e.target.value);
                }}
              />
            </label>
            <label>
              <span>Kata Sandi</span>
              <div className="login-v3-password">
                <input
                  ref={passwordInput}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  type={visible ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => {
                    setDemo("");
                    setPassword(e.target.value);
                  }}
                />
                <button
                  type="button"
                  aria-label={
                    visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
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
              ? "Gunakan akun yang telah diaktifkan administrator. Hak akses mengikuti peran dan OPD akun Anda."
              : "Koneksi Supabase belum diatur. Administrator perlu mengisi konfigurasi aplikasi sebelum Anda dapat masuk."}
          </p>
          <div className="login-v3-copyright">© {year} KSKK Command Center</div>
        </div>
      </section>
    </main>
  );
}
