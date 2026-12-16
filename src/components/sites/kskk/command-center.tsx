 "use client";
/* eslint-disable @next/next/no-img-element */
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowRightLeft,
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
  Inbox,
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
import { PdScope, usePdFilter } from "./pd-filter";
import { useStore } from "./store";
import { Login } from "./login";
import { DemoAccountSelect } from "./demo-account-select";
import { Dashboard } from "./dashboard";
import { AdminSection } from "./sections";
import { ModulePage } from "./modules";
import { Modal } from "./shared";
import { CalendarButton } from "./calendar";
import { FlowDocuments, PlanningDocuments } from "./planning";
import { VillagesPage } from "./villages";
import { dimensionHome, menuFor, moduleLabels, placeOf, recapHref, reviewerCanOpen, reviewerDimension, uploadsHref, type MenuItem } from "./menu";
import { inbox, roleLabel } from "@/lib/kskk/workflow";
import { flowPages, villagesSection } from "@/lib/kskk/flows";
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
  inbox: Inbox,
};
type Props = {
  module: string;
  /** Halaman di luar modul dan ?section=, mis. submenu Instrumen Monev: alamat dan isinya. */
  path?: string;
  children?: ReactNode;
};
export function CommandCenter(props: Props) {
  return <Center {...props} />;
}
function Center({ module, path, children }: Props) {
  const { ready, session, login, error, refresh, logout } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const section = params.get("section");
  // Alamat halaman ini pada menu; tab Evaluasi & Penghargaan memiliki submenu masing-masing.
  const href =
    path ??
    (section
      ? `/${module}?section=${section}`
      : module === "evaluasi"
        ? `/evaluasi?tab=${params.get("tab") ?? "laporan"}`
        : `/${module}`);
  const dimension = reviewerDimension(session?.role);
  const requestedDimension = params.get("dimensi");
  const redirect = dimension && (
    !reviewerCanOpen(dimension, href) ||
    (href === recapHref && requestedDimension && requestedDimension !== dimension.no)
  ) ? dimensionHome(dimension) : null;
  useEffect(() => {
    if (ready && !session && module !== "login") router.replace("/login");
    else if (ready && redirect) router.replace(redirect);
  }, [ready, session, module, router, redirect]);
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
  if (redirect) return null;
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
    <PdScope key={session.id + ":" + module} module={module}>
      <Shell module={module} href={href}>
        {children ? (
          children
        ) : module === "perencanaan" && section === "dokumen-perencanaan" ? (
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
    </PdScope>
  );
}
/** Posisi gulir menu samping; Shell dipasang ulang setiap kali berpindah halaman. */
let menuScroll = 0;
function Shell({
  module,
  href,
  children,
}: {
  module: string;
  href: string;
  children: ReactNode;
}) {
  const { state, setState, session, demoLogin, login, logout, refresh, saving } = useStore();
  const params = useSearchParams();
  const { unit } = usePdFilter();
  const uploadsOpen = module === "kotak-masuk" && params.get("tab") === "unggahan";
  const opd = state.opd;
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false),
    [switching, setSwitching] = useState(false),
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
  // Menu tetap di posisinya setelah berpindah halaman, dan butir halaman ini selalu terlihat.
  const menuRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    menu.scrollTop = menuScroll;
    const item = menu.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    if (item && (item.top < box.top || item.bottom > box.bottom))
      menu.scrollTop += item.top - box.top - (box.height - item.height) / 2;
  }, [href]);
  if (!session) return null;
  const dimension = reviewerDimension(session.role);
  const home = dimension ? dimensionHome(dimension) : "/dashboard";
  const accountSwitch = demoLogin && (
    <div className="account-switch" title="Ganti akun demo">
      <ArrowRightLeft size={16} aria-hidden="true" />
      <DemoAccountSelect
        label="Ganti akun demo"
        placeholder={switching ? "Beralih akun…" : "Ganti akun demo"}
        disabled={saving || switching}
        onSelect={async (email, password) => {
          if (!email || saving || switching) return;
          setSwitching(true);
          const success = await login(email, password);
          setSwitching(false);
          if (success) router.replace("/dashboard");
        }}
      />
      <ChevronDown size={14} aria-hidden="true" />
    </div>
  );
  const results = dimension ? [] : [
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
  const pending = inbox(state, session, undefined, unit).length;
  const openWarnings = state.warnings.filter((w) =>
    !w.resolved && (!unit || state.activities.some((a) => a.id === w.activityId && a.opdId === unit)),
  ).length;
  const badges: Record<string, ReactNode> = {
    "kotak-masuk": pending > 0 && <em>{pending}</em>,
    "early-warning": <em>{openWarnings}</em>,
  };
  const menu = menuFor(session.role, state);
  const place = placeOf(menu, href, module) ?? (dimension ? placeOf(menu, home, "monev") : null);
  const menuItem = ({ key, label, icon, href: direct, blocks = [] }: MenuItem) => {
    const active = place?.item.key === key;
    const Icon = icons[icon];
    const content = (
      <>
        {Icon ? <Icon size={19} /> : <span className="nav-no">{icon}</span>}
        <span>{label}</span>
        {badges[key]}
      </>
    );
    if (direct)
      return (
        <Link
          key={key}
          href={direct}
          title={label}
          className={`nav-item ${active ? "active" : ""}`}
          aria-current={active ? "page" : undefined}
          onClick={() => setMobile(false)}
        >
          {content}
        </Link>
      );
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
          {content}
          <span className={`nav-chevron ${expanded ? "nav-chevron-open" : ""}`}>
            <ChevronRight size={14} />
          </span>
        </button>
        {expanded && (
          <div className="nav-submenu">
            {blocks.map((block, i) => (
              <Fragment key={i}>
                {block.label && <span className="nav-subcaption">{block.label}</span>}
                {block.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`nav-subitem ${link.href === href ? "active" : ""}`}
                    aria-current={link.href === href ? "page" : undefined}
                    onClick={() => setMobile(false)}
                  >
                    <span className="submenu-dot" />
                    <span>{link.label}</span>
                  </Link>
                ))}
              </Fragment>
            ))}
          </div>
        )}
      </div>
    );
  };
  return (
    <div
      className={`app-shell ${collapsed ? "collapsed" : ""} ${presentation ? "presentation" : ""}`}
      inert={switching}
      aria-busy={switching}
    >
      {mobile && (
        <div className="mobile-overlay" onClick={() => setMobile(false)} />
      )}
      <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
        <Link href={home} className="brand">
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
        <nav
          aria-label="Navigasi utama"
          ref={menuRef}
          onScroll={(e) => {
            menuScroll = e.currentTarget.scrollTop;
          }}
        >
          {menu.map((section) => (
            <div
              key={section.label}
              className="nav-section"
              role="group"
              aria-label={section.label}
            >
              <div className="nav-caption">{section.label}</div>
              {section.items.map(menuItem)}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-note">
            <span className="live-dot" />
            Basis data terhubung<small>Supabase</small>
          </div>
          <button
            className="sidebar-profile"
            aria-expanded={profile}
            onClick={() => setProfile(!profile)}
          >
            <span className="avatar">{initials}</span>
            <span>
              <strong>{session.name}</strong>
              <small>{roleLabel(session.role)}</small>
            </span>
            <ChevronDown size={15} />
          </button>
          {accountSwitch}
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
            <span>{place?.section.label ?? "Ruang Kerja"}</span>
            <ChevronRight size={14} />
            <strong>{place?.item.label ?? moduleLabels[module]}</strong>
          </div>
          <div className="topbar-tools">
            {dimension ? (
              <Link className="btn" href="/kotak-masuk" aria-label={`Kotak masuk ${dimension.title}, ${pending} menunggu`}>
                <Inbox size={17} /> {pending}
              </Link>
            ) : (
              <>
                <CalendarButton />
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
              </>
            )}
            <button
              className="avatar top-avatar"
              aria-label="Menu profil"
              aria-expanded={profile}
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
            {accountSwitch}
            {!dimension && (
              <Link href="/pengaturan" onClick={() => setProfile(false)}>
                Profil & Pengaturan
              </Link>
            )}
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
          {dimension && module !== "monev" && (
            <nav className="monev-links" aria-label="Navigasi dimensi">
              <Link className="btn" href={home}>{dimension.title}</Link>
              {uploadsOpen ? (
                <Link className="btn" href="/kotak-masuk">Menunggu pemeriksaan</Link>
              ) : (
                <Link className="btn" href={uploadsHref}>Unggahan PD</Link>
              )}
              {href !== recapHref && <Link className="btn" href={recapHref}>Penilaian</Link>}
            </nav>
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
