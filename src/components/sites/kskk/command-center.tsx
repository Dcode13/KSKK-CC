"use client";
import Image from "next/image";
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
  CalendarRange,
  ListChecks,
  PanelLeftOpen,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileChartColumnIncreasing,
  FileSignature,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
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
import { ThemeToggle } from "./theme";
import { Login } from "./login";
import { Chatbot, MenuPrompt } from "./chatbot";
import { planningKey } from "./chatbot-help";
import { DemoAccountSelect } from "./demo-account-select";
import { Dashboard } from "./dashboard";
import { ApbdPage } from "./apbd";
import { AdminSection } from "./sections";
import { ModulePage } from "./modules";
import { Modal } from "./shared";
import { CalendarButton } from "./calendar";
import { FlowDocuments, PlanningDocuments } from "./planning";
import { VillagesPage } from "./villages";
import { DraftsPage } from "./drafts";
import { dimensionHome, itemPages, menuFor, moduleLabels, pagesOf, placeOf, recapHref, reviewerCanOpen, reviewerDimension, tabsOf, uploadsHref, type MenuItem } from "./menu";
import { inbox, roleLabel, todayWita } from "@/lib/kskk/workflow";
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
  plan: CalendarRange,
  execute: ListChecks,
  award: Award,
  inbox: Inbox,
  approval: FileSignature,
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
  const { ready, session, duties, login, error, refresh, logout } = useStore();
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
  const redirect = dimension && module !== "login" && (
    !reviewerCanOpen(dimension, href) ||
    (href === recapHref && requestedDimension && requestedDimension !== dimension.no)
  ) ? (duties.length ? "/dashboard" : dimensionHome(dimension)) : null;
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
    <PdScope key={[session.id, session.role, module].join(":")} module={module}>
      <Shell module={module} href={href}>
        {children ? (
          children
        ) : module === "tahapan-perencanaan" || module === "tahapan-pelaksanaan" ? (
          <ApbdPage planning={module === "tahapan-perencanaan"} />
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
        ) : module === "persetujuan" ? (
          <DraftsPage />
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
  const { state, setState, session, duties, duty, setDuty, demoLogin, login, logout, refresh, saving } = useStore();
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
  const [menuQuery, setMenuQuery] = useState("");
  // Menu yang baru diklik dan pertanyaan yang diajukan dari menu.
  const [chatMenu, setChatMenu] = useState<string | null>(null);
  const [chatRequest, setChatRequest] = useState<{ question: string } | null>(null);
  const menuTerm = menuQuery.trim().toLowerCase();
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  const drawerOpener = useRef<HTMLButtonElement>(null);
  const openDrawer = (button: HTMLButtonElement) => {
    drawerOpener.current = button;
    setCollapsed(false);
    setMobile(true);
  };
  const [query, setQuery] = useState(""),
    [notices, setNotices] = useState(false),
    [profile, setProfile] = useState(false),
    [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!mobile) return;
    const desktop = window.matchMedia("(min-width: 961px)");
    const closeDrawer = () => setMobile(false);
    desktop.addEventListener("change", closeDrawer);
    drawerClose.current?.focus();
    const opener = drawerOpener.current;
    return () => {
      desktop.removeEventListener("change", closeDrawer);
      if (!document.querySelector('[role="dialog"]')) opener?.focus({ preventScroll: true });
    };
  }, [mobile]);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  useEffect(() => {
    const dismiss = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest(".global-search, .search-toggle")) {
        setQuery("");
        setSearchOpen(false);
      }
      if (!event.target.closest(".profile-menu, .top-avatar, .sidebar-profile")) setProfile(false);
    };
    const close = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && searchRef.current &&
          !mobile && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        setProfile(false);
        setSearchOpen(true);
        searchRef.current.focus();
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setMenuQuery("");
        setNotices(false);
        setProfile(false);
        setMobile(false);
        setQuery("");
      }
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [mobile]);
  // Menu tetap di posisinya setelah berpindah halaman, dan butir halaman ini selalu terlihat.
  const menuRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    if (menuTerm) {
      menu.scrollTop = 0;
      return;
    }
    menu.scrollTop = menuScroll;
    const item = menu.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    if (item && (item.top < box.top || item.bottom > box.bottom))
      menu.scrollTop += item.top - box.top - (box.height - item.height) / 2;
  }, [href, mobile, menuTerm]);
  // Tab halaman ini terlihat meski barisnya lebih lebar dari layar ponsel.
  const tabsRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const tabs = tabsRef.current;
    const tab = tabs?.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    if (!tabs || !tab) return;
    const box = tabs.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right)
      tabs.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
  }, [href]);
  if (!session) return null;
  const dimension = reviewerDimension(session.role);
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
  const results = dimension || query.trim().length < 2 ? [] : [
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
  const initials = session.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const pending = inbox(state, session, undefined, unit).length;
  const openWarnings = state.warnings.filter((w) =>
    !w.resolved && (!unit || state.activities.some((a) => a.id === w.activityId && a.opdId === unit)),
  ).length;
  const badges: Record<string, ReactNode> = {
    "kotak-masuk": pending > 0 && <em>{pending}</em>,
    "early-warning": <em>{openWarnings}</em>,
  };
  const menu = menuFor(session.role, state);
  const shortcuts = [
    { href: "/dashboard", label: "Dasbor", icon: LayoutDashboard },
    { href: "/kotak-masuk", label: "Kotak masuk", icon: Inbox },
    ...(dimension
      ? [{ href: uploadsHref, label: "Unggahan", icon: ClipboardList },
         { href: recapHref, label: "Penilaian", icon: ChartNoAxesCombined }]
      : [{ href: "/alur-kerja", label: "Alur kerja", icon: Workflow },
         { href: "/kalender", label: "Kalender", icon: CalendarDays }]),
  ];
  // Pencarian menu juga menemukan halaman yang dibuka dari tab.
  const matches = menuTerm ? menu.flatMap(({ items }) => items.flatMap((item) =>
    itemPages(item)
      .filter((link) => (item.label + " " + link.label).toLowerCase().includes(menuTerm))
      .map((link) => ({ ...link, parent: item.label })),
  )) : [];
  const place = placeOf(menu, href, module) ?? (dimension ? placeOf(menu, dimensionHome(dimension), "monev") : null);
  // Evaluasi & Penghargaan sudah punya tab sendiri di halamannya.
  const pageTabs = module === "evaluasi" ? null : tabsOf(menu, href);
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
          onClick={() => {
            setMobile(false);
            setChatMenu(null);
          }}
        >
          {content}
        </Link>
      );
    const expanded = !collapsed && (groups[key] ?? active);
    return (
      <div key={key} className={`nav-group ${active ? "group-active" : ""}`}>
        <button
          className={`nav-item nav-parent ${active ? "active" : ""}`}
          title={label}
          aria-expanded={expanded}
          onClick={() => {
            setGroups({ ...groups, [key]: !expanded });
            setChatMenu(expanded ? null : key);
            if (key === planningKey && !mobile && !expanded) setChatRequest({ question: "" });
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
            {mobile && (
              <MenuPrompt label={label} onAsk={(question) => {
                setMobile(false);
                setChatMenu(key);
                setChatRequest({ question });
              }} />
            )}
            {blocks.map((block, i) => (
              <Fragment key={i}>
                {block.label && <span className="nav-subcaption">{block.label}</span>}
                {block.links.map((link) => {
                  const current = pagesOf(link).some((page) => page.href === href);
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={`nav-subitem ${current ? "active" : ""}`}
                      aria-current={current ? "page" : undefined}
                      onClick={() => {
                        setMobile(false);
                        setChatMenu(null);
                      }}
                    >
                      <span className="submenu-dot" />
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
              </Fragment>
            ))}
          </div>
        )}
      </div>
    );
  };
  return (
    <div
      className={`app-shell ${collapsed && !mobile ? "collapsed" : ""} ${presentation ? "presentation" : ""}`}
      inert={switching}
      aria-busy={switching}
    >
      {mobile && (
        <div className="mobile-overlay" onClick={() => setMobile(false)} />
      )}
      <aside id="side-menu" className={`sidebar ${mobile ? "mobile-open" : ""}`}
        role={mobile ? "dialog" : undefined} aria-modal={mobile || undefined} aria-label="Menu utama">
        <button ref={drawerClose} className="drawer-close icon-btn" aria-label="Tutup navigasi" onClick={() => setMobile(false)}>
          <X size={20} />
        </button>
        <Link href="/dashboard" className="brand" onClick={() => setMobile(false)}>
          <span className="brand-mark">
            <Image width={48} height={48}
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
        <div className="menu-search">
          <Search size={16} />
          <input type="search" value={menuQuery} aria-label="Cari menu" placeholder="Cari menu…"
            onChange={(event) => setMenuQuery(event.target.value)} />
        </div>
        <nav
          aria-label="Navigasi utama"
          ref={menuRef}
          onScroll={(e) => {
            if (!menuTerm) menuScroll = e.currentTarget.scrollTop;
          }}
        >
          {menuTerm ? (
            <div className="menu-matches">
              <p role="status">{matches.length ? `${matches.length} menu ditemukan` : "Menu tidak ditemukan"}</p>
              {matches.map((link) => (
                <Link key={link.parent + link.href} href={link.href}
                  onClick={() => { setMenuQuery(""); setMobile(false); }}>
                  {link.label !== link.parent && <small>{link.parent}</small>}
                  {link.label}
                </Link>
              ))}
            </div>
          ) : menu.map((section) => (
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
          <button
            className="sidebar-profile"
            aria-expanded={profile}
            onClick={() => { setMobile(false); setProfile(!profile); }}
          >
            <span className="avatar">{initials}</span>
            <span>
              <strong>{session.name}</strong>
              <small>{roleLabel(session.role)}</small>
            </span>
            <ChevronDown size={15} />
          </button>
          {accountSwitch}
          <button className="logout" aria-label="Keluar dari akun" onClick={() => { setMobile(false); setConfirm(true); }}>
            <LogOut size={16} />
            <span>Keluar dari akun</span>
          </button>
        </div>
      </aside>
      <div className="workspace" inert={mobile}>
        <div className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-btn desktop-toggle"
              aria-label={collapsed ? "Perluas menu samping" : "Ciutkan menu samping"}
              aria-controls="side-menu" aria-expanded={!collapsed}
              onClick={() => { setMenuQuery(""); setCollapsed(!collapsed); }}
            >
              {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
            </button>
            <button
              className="icon-btn mobile-toggle"
              aria-label="Buka navigasi"
              aria-controls="side-menu" aria-expanded={mobile}
              onClick={(event) => openDrawer(event.currentTarget)}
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
                <button className="icon-btn search-toggle" aria-label="Buka pencarian"
                  aria-expanded={searchOpen} onClick={() => { setQuery(""); setSearchOpen(!searchOpen); }}>
                  {searchOpen ? <X size={20} /> : <Search size={19} />}
                </button>
                <div className={`global-search ${searchOpen ? "search-open" : ""}`}>
                  <Search size={17} />
                  <input
                    ref={searchRef} type="search" aria-label="Pencarian global"
                    placeholder="Cari data…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <kbd>Ctrl K</kbd>
                  {query.length > 1 && (
                    <div className="search-results">
                      <span className="dropdown-label">HASIL PENCARIAN</span>
                      {results.length ? (
                        results.map((r, i) => (
                          <Link
                            href={`${r.route}?q=${encodeURIComponent(r.query)}`}
                            key={i}
                            onClick={() => { setSearchOpen(false); setQuery(""); }}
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
            <ThemeToggle />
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
        <nav className="mobile-bar" aria-label="Navigasi cepat">
          {shortcuts.map(({ href: target, label, icon: Icon }) => {
            const current = target === uploadsHref ? uploadsOpen : !uploadsOpen && href === target;
            return (
              <Link key={target} href={target} aria-current={current ? "page" : undefined}>
                <Icon size={20} />{label}
                {target === "/kotak-masuk" && pending > 0 && <em>{pending > 99 ? "99+" : pending}</em>}
              </Link>
            );
          })}
          <button onClick={(event) => openDrawer(event.currentTarget)} aria-controls="side-menu" aria-expanded={mobile}>
            <Menu size={20} />Menu
          </button>
        </nav>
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
            <button disabled={saving} onClick={() => { setProfile(false); void refresh(); }}>
              Muat ulang data
            </button>
            <button
              onClick={() => {
                setProfile(false);
                setPresentation(!presentation);
                setCollapsed(!presentation);
              }}
            >
              {presentation ? "Keluar mode presentasi" : "Mode presentasi"}
            </button>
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
          {duties.length > 0 && (
            <nav className="duty-switch" aria-label="Tugas akun">
              <span>Bertugas sebagai</span>
              {duties.map((item) => (
                <button key={item.duty} type="button" aria-pressed={item.duty === duty} disabled={saving}
                  onClick={() => {
                    setDuty(item.duty);
                    if (module !== "dashboard") router.replace("/dashboard");
                  }}>
                  {item.duty ? `Pemeriksa ${item.label}` : item.label}
                  {item.pending > 0 && <em aria-label={`${item.pending} tindakan menunggu`}>{item.pending}</em>}
                </button>
              ))}
            </nav>
          )}
          {dimension && module !== "monev" && (
            <nav className="monev-links" aria-label="Navigasi dimensi">
              <Link className="btn" href={dimensionHome(dimension)} aria-label={"Instrumen " + dimension.title}>
                {module === "dashboard" ? "Instrumen" : dimension.title}
              </Link>
              {uploadsOpen ? (
                <Link className="btn" href="/kotak-masuk">Menunggu pemeriksaan</Link>
              ) : (
                <Link className="btn" href={uploadsHref}>Unggahan PD</Link>
              )}
              {href !== recapHref && <Link className="btn" href={recapHref}>Penilaian</Link>}
            </nav>
          )}
          {pageTabs && (
            <nav ref={tabsRef} className="page-tabs" aria-label={`Halaman ${pageTabs.label}`}>
              {pageTabs.tabs.map((tab) => (
                <Link key={tab.href} href={tab.href} aria-current={tab.href === href ? "page" : undefined}>
                  {tab.label}
                </Link>
              ))}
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
        <Chatbot
          role={session.role} menu={menu} href={href} steps={state.instrumentSteps} pending={pending}
          stages={state.stages} instrumentStages={state.instrumentStages} year={state.settings.year}
          live={{ state, session, unit, today: todayWita() }}
          phase={module === "tahapan-perencanaan" ? params.get("tahap") ?? "P1" : module === "tahapan-pelaksanaan" ? params.get("tahap") ?? "L1" : undefined}
          menuKey={chatMenu ?? place?.item.key}
          request={chatRequest}
          onDismiss={() => {
            setChatRequest(null);
            setChatMenu(null);
          }}
        />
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
