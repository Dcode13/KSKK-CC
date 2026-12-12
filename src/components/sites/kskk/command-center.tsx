"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  Award,
  Bell,
  BellRing,
  Building2,
  CalendarDays,
  ChartColumn,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileChartColumnIncreasing,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  PanelLeftClose,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Workflow,
  X,
} from "lucide-react";
import navigation from "./navigation.json";
import { useStore } from "./store";
import { Login } from "./login";
import { Dashboard } from "./dashboard";
import { AdminSection } from "./sections";
import { ModulePage } from "./modules";
import { Modal } from "./shared";
import { FlowDocuments, PlanningDocuments } from "./planning";
import { VillagesPage } from "./villages";
import { inbox, planningDocumentsHref, roleLabel } from "@/lib/kskk/workflow";
import { flowHref, flowPages, villagesLabel, villagesSection } from "@/lib/kskk/flows";
import { noticeLabel, warningTypeLabel } from "@/lib/kskk/labels";
const icons: Record<string, typeof LayoutDashboard> = {
  es: LayoutDashboard,
  ec: ClipboardList,
  ef: Activity,
  eg: ShoppingBag,
  ew: FileChartColumnIncreasing,
  ek: ChartNoAxesCombined,
  eb: Building2,
  ep: BellRing,
  ShieldCheck: ShieldCheck,
  eS: Settings,
  workflow: Workflow,
  calendar: CalendarDays,
  award: Award,
};
const labels: Record<string, string> = {
  dashboard: "Dasbor",
  "alur-kerja": "Alur Kerja KSKK",
  kalender: "Kalender KSKK",
  evaluasi: "Evaluasi & Penghargaan",
  perencanaan: "Perencanaan & Penganggaran",
  monitoring: "Pemantauan Kegiatan",
  "early-warning": "Peringatan Dini",
  pengadaan: "Pengadaan / PBJ",
  apip: "APIP & LHP",
  opd: "Perangkat Daerah",
  scorecard: "Kartu Skor KSKK",
  laporan: "Laporan",
  pengaturan: "Pengaturan",
};
type NavLink = { label: string; href: string };
/** Submenu pada navigasi role selain administrator. */
const roleGroups: Record<string, NavLink[]> = {
  perencanaan: [
    { label: "Dokumen Perencanaan", href: planningDocumentsHref },
    ...flowPages.map((page) => ({ label: page.label, href: flowHref(page.id) })),
    { label: villagesLabel, href: flowHref(villagesSection) },
    { label: "ROK & Tonggak Capaian", href: "/perencanaan" },
  ],
};
/** Tim Penyusun Renja hanya bekerja pada alur Renja PD-nya. */
const teamMenu = ["dashboard", "alur-kerja", "kalender", "perencanaan"];
const teamGroups: Record<string, NavLink[]> = {
  perencanaan: [{ label: "Dokumen Perencanaan", href: planningDocumentsHref }],
};
export function CommandCenter({ module }: { module: string }) {
  return <Center module={module} />;
}
function Center({ module }: { module: string }) {
  const { ready, session, login, error, refresh, logout } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const section = params.get("section");
  useEffect(() => {
    if (ready && !session && module !== "login") router.replace("/login");
  }, [ready, session, module, router]);
  // Selama data dimuat, Store menampilkan LoadingScreen.
  if (!ready) return null;
  if (error)
    return (
      <div className="loading">
        <p role="alert">{error}</p>
        <button className="btn primary" onClick={() => void refresh()}>
          Muat ulang data
        </button>
        <button className="btn" onClick={() => void logout()}>
          Kembali ke halaman masuk
        </button>
      </div>
    );
  if (module === "login" || !session)
    return (
      <Login
        onLogin={async (email, password) => {
          const success = await login(email, password);
          if (success) router.push("/dashboard");
          return success;
        }}
      />
    );
  const flow =
    module === "perencanaan" ? flowPages.find((page) => page.id === section) : undefined;
  return (
    <Shell module={module} section={section}>
      {module === "perencanaan" && section === "dokumen-perencanaan" ? (
        <PlanningDocuments />
      ) : flow ? (
        <FlowDocuments key={flow.id} page={flow} />
      ) : module === "perencanaan" && section === villagesSection ? (
        <VillagesPage />
      ) : section ? (
        <AdminSection
          key={module + section}
          module={module}
          section={section}
        />
      ) : module === "dashboard" ? (
        <Dashboard />
      ) : (
        <ModulePage key={module} module={module} />
      )}
    </Shell>
  );
}
function Shell({
  module,
  section,
  children,
}: {
  module: string;
  section: string | null;
  children: ReactNode;
}) {
  const { state, setState, session, logout, refresh, saving } = useStore();
  const opd = state.opd;
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false),
    [presentation, setPresentation] = useState(false),
    [groups, setGroups] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState(""),
    [notices, setNotices] = useState(false),
    [profile, setProfile] = useState(false),
    [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotices(false);
        setProfile(false);
        setMobile(false);
        setQuery("");
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, []);
  if (!session) return null;
  const results = [
    ...opd.map((o) => ({
      name: o.short,
      kind: "OPD",
      route: "/opd",
      query: o.short,
    })),
    ...state.activities.map((a) => ({
      name: a.name,
      kind: a.code,
      route: "/monitoring",
      query: a.name,
    })),
    ...state.warnings.map((w) => ({
      name: w.id + " · " + warningTypeLabel(w.type),
      kind: "Peringatan",
      route: "/early-warning",
      query: w.id,
    })),
    ...state.procurement.map((p) => ({
      name: p.name,
      kind: p.id,
      route: "/pengadaan",
      query: p.id,
    })),
  ]
    .filter((x) =>
      (x.name + " " + x.kind).toLowerCase().includes(query.toLowerCase()),
    )
    .slice(0, 9);
  const initials = session.name.slice(0, 2).toUpperCase();
  const pending = inbox(state, session).length;
  const current = section ? `/${module}?section=${section}` : `/${module}`;
  const openWarnings = state.warnings.filter((w) => !w.resolved).length;
  const team = session.role === "Tim Penyusun Renja";
  const navGroup = (
    key: string,
    label: string,
    Icon: typeof LayoutDashboard,
    children: NavLink[],
    badge?: ReactNode,
  ) => {
    const active = children.some((c) => c.href === current);
    const expanded = groups[key] ?? active;
    return (
      <div key={key} className={`nav-group ${active ? "group-active" : ""}`}>
        <button
          className={`nav-item nav-parent ${active ? "active" : ""}`}
          title={label}
          aria-expanded={expanded}
          onClick={() => {
            setGroups({ ...groups, [key]: !expanded });
            if (collapsed) setCollapsed(false);
          }}
        >
          <Icon size={19} />
          <span>{label}</span>
          {badge}
          <span className={`nav-chevron ${expanded ? "nav-chevron-open" : ""}`}>
            <ChevronRight size={14} />
          </span>
        </button>
        {expanded && (
          <div className="nav-submenu">
            {children.map((c) => (
              <Link
                key={c.href}
                href={c.href}
                className={`nav-subitem ${c.href === current ? "active" : ""}`}
                onClick={() => setMobile(false)}
              >
                <span className="submenu-dot" />
                <span>{c.label}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  };
  return (
    <div
      className={`app-shell ${collapsed ? "collapsed" : ""} ${presentation ? "presentation" : ""}`}
    >
      {mobile && (
        <div className="mobile-overlay" onClick={() => setMobile(false)} />
      )}
      <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
        <Link href="/dashboard" className="brand">
          <span className="brand-mark">
            <img
              src="/sites/kskk/logo.png"
              alt="Logo KSKK"
              className="brand-logo"
            />
          </span>
          <span>
            <b>
              KSKK<span className="brand-dot">.</span>
            </b>
            <small>COMMAND CENTER</small>
          </span>
        </Link>
        <div className="sidebar-region">
          <span className="region-icon">
            <ChartColumn size={17} />
          </span>
          <div>
            <strong>{state.settings.region}</strong>
            <small>Tahun Anggaran {state.settings.year}</small>
          </div>
          <ChevronDown size={14} />
        </div>
        <div className="nav-caption">RUANG KERJA</div>
        <nav aria-label="Navigasi utama">
          {session.role === "Admin KSKK"
            ? navigation.map((g) => {
                const Icon = icons[g.icon] || LayoutDashboard;
                if (!g.children)
                  return (
                    <Link
                      key={g.key}
                      href={"/" + g.path}
                      title={g.label}
                      className={`nav-item ${module === g.path && !section ? "active" : ""}`}
                      onClick={() => setMobile(false)}
                    >
                      <Icon size={19} />
                      <span>{g.label}</span>
                      {g.key === "alur-kerja" && pending > 0 && (
                        <em>{pending}</em>
                      )}
                    </Link>
                  );
                return navGroup(
                  g.key,
                  g.label,
                  Icon,
                  g.children,
                  g.key === "early-warning" && <em>{openWarnings}</em>,
                );
              })
            : Object.entries(labels)
                .filter(([path]) => !team || teamMenu.includes(path))
                .map(([path, label]) => {
                  const Icon =
                    icons[navigation.find((n) => n.path === path)?.icon || ""] ||
                    Building2;
                  const groups = team ? teamGroups : roleGroups;
                  if (groups[path])
                    return navGroup(path, label, Icon, groups[path]);
                  return (
                    <Link
                      key={path}
                      href={"/" + path}
                      className={`nav-item ${path === module ? "active" : ""}`}
                      onClick={() => setMobile(false)}
                    >
                      <Icon size={19} />
                      <span>{label}</span>
                      {path === "early-warning" && <em>{openWarnings}</em>}
                      {path === "alur-kerja" && pending > 0 && <em>{pending}</em>}
                    </Link>
                  );
                })}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-note">
            <span className="live-dot" />
            Basis data terhubung<small>Supabase</small>
          </div>
          <button
            className="sidebar-profile"
            onClick={() => setProfile(!profile)}
          >
            <span className="avatar">{initials}</span>
            <span>
              <strong>{session.name}</strong>
              <small>{roleLabel(session.role)}</small>
            </span>
            <ChevronDown size={15} />
          </button>
          <button className="logout" onClick={() => setConfirm(true)}>
            <LogOut size={16} />
            <span>Keluar dari akun</span>
          </button>
        </div>
      </aside>
      <div className="workspace">
        <div className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-btn desktop-toggle"
              aria-label="Ciutkan menu samping"
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeftClose size={19} />
            </button>
            <button
              className="icon-btn mobile-toggle"
              aria-label="Buka navigasi"
              onClick={() => setMobile(!mobile)}
            >
              <Menu size={21} />
            </button>
            <span>Ruang Kerja</span>
            <ChevronRight size={14} />
            <strong>{labels[module]}</strong>
          </div>
          <div className="topbar-tools">
            <span className="fiscal">
              <CalendarDays size={14} /> TA {state.settings.year}
            </span>
            <div className="global-search">
              <Search size={17} />
              <input
                aria-label="Pencarian global"
                placeholder="Cari apa saja…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <kbd>⌕</kbd>
              {query.length > 1 && (
                <div className="search-results">
                  <span className="dropdown-label">HASIL PENCARIAN</span>
                  {results.length ? (
                    results.map((r, i) => (
                      <Link
                        href={`${r.route}?q=${encodeURIComponent(r.query)}`}
                        key={i}
                        onClick={() => setQuery("")}
                      >
                        <span>
                          <strong>{r.name}</strong>
                          <small>{r.kind}</small>
                        </span>
                        <ChevronRight size={14} />
                      </Link>
                    ))
                  ) : (
                    <p>Tidak ada hasil ditemukan.</p>
                  )}
                </div>
              )}
            </div>
            <button
              className="icon-btn bell"
              aria-label="Pusat Notifikasi"
              onClick={() => setNotices(true)}
            >
              <Bell size={19} />
              {state.notifications.some((n) => !n.read) && <i />}
            </button>
            <button
              className="avatar top-avatar"
              aria-label="Menu profil"
              onClick={() => setProfile(!profile)}
            >
              {initials}
            </button>
          </div>
        </div>
        {profile && (
          <div className="profile-menu">
            <strong>{session.name}</strong>
            <p>{roleLabel(session.role)}</p>
            <Link href="/pengaturan" onClick={() => setProfile(false)}>
              Profil & Pengaturan
            </Link>
            <button
              onClick={() => {
                setProfile(false);
                setConfirm(true);
              }}
            >
              Keluar
            </button>
          </div>
        )}
        <main>
          {module !== "dashboard" && (
            <div className="page-utility">
              <span>
                <span className="live-dot" /> DATA TERINTEGRASI <i /> Tahun{" "}
                {state.settings.year}
              </span>
              <button disabled={saving} onClick={() => void refresh()}>
                Muat ulang
              </button>
              <button
                onClick={() => {
                  setPresentation(!presentation);
                  setCollapsed(!presentation);
                }}
              >
                <Monitor size={14} />
                {presentation
                  ? "Keluar Mode Presentasi"
                  : "Mode Presentasi"}
              </button>
            </div>
          )}
          {children}
          <footer>
            <span>© {state.settings.year} KSKK Command Center</span>
            <span>
              Kebijakan Strategis Kecepatan dan Ketepatan{" "}
              <span className="live-dot" />
            </span>
          </footer>
        </main>
      </div>
      {notices && (
        <div
          className="drawer-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNotices(false);
          }}
        >
          <aside
            className="notification-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Pusat Notifikasi"
          >
            <div className="modal-head">
              <h2>Pusat Notifikasi</h2>
              <button
                className="icon-btn"
                aria-label="Tutup notifikasi"
                onClick={() => setNotices(false)}
              >
                <X size={20} />
              </button>
            </div>
            <p className="muted">
              {state.notifications.filter((n) => !n.read).length} notifikasi
              belum dibaca
            </p>
            <button
              className="text-btn"
              onClick={() =>
                setState((s) => ({
                  ...s,
                  notifications: s.notifications.map((n) => ({
                    ...n,
                    read: true,
                  })),
                }))
              }
            >
              Tandai semua dibaca
            </button>
            {state.notifications.map((n) => (
              <Link
                className={`notification ${n.read ? "read" : ""}`}
                href={n.route}
                key={n.id}
                onClick={() => {
                  setState((s) => ({
                    ...s,
                    notifications: s.notifications.map((x) =>
                      x.id === n.id ? { ...x, read: true } : x,
                    ),
                  }));
                  setNotices(false);
                }}
              >
                <span className={"notice-type " + n.title.toLowerCase()}>
                  {noticeLabel(n.title)}
                </span>
                <p>{n.text}</p>
                <small>
                  {new Date(n.created_at).toLocaleDateString("id-ID")}
                </small>
              </Link>
            ))}
          </aside>
        </div>
      )}
      {confirm && (
        <Modal title="Konfirmasi" onClose={() => setConfirm(false)}>
          <p>
            Keluar dari akun? Perubahan yang sudah disimpan tetap tersedia di
            basis data.
          </p>
          <div className="form-actions">
            <button className="btn" onClick={() => setConfirm(false)}>
              Batal
            </button>
            <button
              className="btn primary"
              onClick={async () => {
                if (await logout()) router.push("/login");
              }}
            >
              Keluar
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
