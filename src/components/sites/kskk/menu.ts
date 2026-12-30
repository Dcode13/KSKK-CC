// Menu samping per role: Ruang Kerja, Tahapan Kegiatan, Instrumen Monev, Monitoring & Evaluasi,
// dan Sistem. Setiap dimensi instrumen menaungi kelompoknya serta modul data yang sudah ada (pengadaan, aset,
// PAD/BERPADU, dan seterusnya), sehingga halaman lama tetap terjangkau. Menu samping hanya memuat halaman utama:
// sekumpulan halaman sejenis menjadi satu tautan, dan halaman lainnya dibuka dari tab di atas halaman.
import { reviewerFor, type Reviewer } from "@/lib/kskk/reviewers";
import navigation from "./navigation.json";
import { flowHref, flowPages, villageSteps, villagesSection } from "@/lib/kskk/flows";
import { dimensions, handledAt, monevHref, recordedIn, type MonevDimension } from "@/lib/kskk/monev-catalog";
import { hasStageRole, planningDocumentsHref, renjaSteps } from "@/lib/kskk/workflow";
import type { AppState, Profile, Role, StageRole } from "@/lib/supabase/types";

export type Page = { label: string; href: string };
/** Tautan menu. Bila punya tab, tautan membuka tab pertamanya dan tab lainnya tampil di atas halaman. */
export type MenuLink = Page & { tabs?: readonly Page[] };
export type MenuItem = {
  key: string;
  label: string;
  /** Kode ikon, atau nomor dimensi instrumen. */
  icon: string;
  /** Tautan langsung; butir lain membuka submenunya. */
  href?: string;
  /** Halaman sejenis yang dibuka dari tab di atas halaman, termasuk halaman `href`. */
  tabs?: readonly Page[];
  /** Isi submenu: kelompok instrumen, lalu halaman data pendukungnya. */
  blocks?: { label?: string; links: MenuLink[] }[];
};
export type MenuSection = { label: string; items: MenuItem[] };
type Entry = {
  key: string;
  /** Kelompok menu, atau nomor dimensi instrumen yang menaungi modul ini. */
  group: string;
  path: string;
  label: string;
  icon: string;
  children?: Page[];
};

/** Satu tautan untuk sekumpulan halaman: membuka halaman pertama, dan semuanya menjadi tab. */
const pageGroup = (label: string, pages: readonly Page[]): MenuLink =>
  pages.length > 1 ? { label, href: pages[0].href, tabs: pages } : pages[0];

/** Nama halaman utama setiap modul. */
export const moduleLabels: Record<string, string> = {
  dashboard: "Dasbor",
  "kotak-masuk": "Kotak Masuk",
  persetujuan: "Draf Persetujuan Dokumen",
  "alur-kerja": "Alur Kerja KSKK",
  kalender: "Kalender KSKK",
  "tahapan-perencanaan": "Tahapan Perencanaan",
  "tahapan-pelaksanaan": "Tahapan Pelaksanaan",
  monev: "Instrumen Monev",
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

const instrumentLabel = moduleLabels.monev;
/** Satu bagian untuk pemantauan dan evaluasi: masing-masing hanya berisi sedikit butir. */
const followUp = "Monitoring & Evaluasi";
const sectionLabels = ["Ruang Kerja", "Tahapan Kegiatan", instrumentLabel, followUp, "Sistem"];
/** `groups` membatasi kelompok instrumen yang tampil; tanpa itu seluruh 36 kelompok. */
function build(entries: readonly Entry[], groups?: ReadonlySet<string>): MenuSection[] {
  const instrument = dimensions.flatMap((dimension): MenuItem[] => {
    const links = dimension.groups
      .filter((group) => !groups || groups.has(group.id))
      .map((group) => ({ label: group.title, href: monevHref(dimension, group) }));
    const data = entries
      .filter((e) => e.group === dimension.no && e.children?.length)
      .map((e) => pageGroup(e.label, e.children!));
    if (!links.length && !data.length) return [];
    return [
      {
        key: `dimensi-${dimension.no}`,
        label: dimension.title,
        icon: dimension.no,
        blocks: [...(links.length ? [{ links }] : []), ...(data.length ? [{ label: "Data pendukung", links: data }] : [])],
      },
    ];
  });
  return sectionLabels
    .map((label) => ({
      label,
      items:
        label === instrumentLabel
          ? instrument
          : entries
              .filter((e) => e.group === label)
              .map(({ key, path, icon, children, label }): MenuItem =>
                children?.length
                  ? { key, icon, ...pageGroup(label, children), label }
                  : { key, label, icon, href: `/${path}` },
              ),
    }))
    .filter((section) => section.items.length);
}

const entries: readonly Entry[] = navigation;
const entry = (key: string) => entries.find((e) => e.key === key)!;
const workspace = entries.filter((e) => e.group === "Ruang Kerja");
/** Tim Penyusun Renja hanya menyusun dokumen Renja PD-nya, jadi tidak mengajukan draf persetujuan. */
const teamWorkspace = workspace.filter((e) => e.key !== "persetujuan");
const adminMenu = build(entries);

// Menu role selain administrator hanya memuat pekerjaannya: kelompok instrumen dan halaman dokumen dibaca dari
// penyusun, verifikator, dan penetap tahapan serta langkah instrumen, sehingga ikut berubah bila administrator
// mengganti penanggung jawabnya. Modul di luar instrumen ditetapkan di bawah ini.
type StaffRole = Exclude<Role, "Admin KSKK" | Reviewer["role"]>;
const evaluationTab = (tab: string) => `/evaluasi?tab=${tab}`;
export const recapHref = evaluationTab("rekap");
export const uploadsHref = "/kotak-masuk?tab=unggahan";
const organization = ["/perencanaan", "/pengadaan", "/apip", "/monitoring", "/early-warning", evaluationTab("laporan"), evaluationTab("tren"), recapHref, "/laporan"];
const leader = [evaluationTab("peringkat"), evaluationTab("keputusan"), evaluationTab("tren"), recapHref, "/scorecard", "/laporan"];
const roleModules: Record<StaffRole, readonly string[]> = {
  "Kepala OPD": organization,
  "Operator OPD": organization,
  "Tim Penyusun Renja": [],
  "Pimpinan Daerah": leader,
  "Sekretaris Daerah": leader,
  Bappeda: ["/laporan"],
  "BPKAD/TAPD": ["/laporan"],
  "Inspektorat/APIP": ["/apip", "/laporan"],
};
/** Role yang punya rekap instrumen di menunya. */
export const opensRecap = (role: Role) =>
  role === "Admin KSKK" || !!reviewerFor(role) || roleModules[role as StaffRole].includes(recapHref);
/** Halaman dokumen tahapan beserta tahapannya. */
const documentPages: readonly { href: string; stages: readonly string[] }[] = [
  { href: planningDocumentsHref, stages: renjaSteps.map((s) => s.id) },
  ...flowPages.map((page) => ({
    href: flowHref(page.id),
    stages: page.flows.flatMap((flow) => flow.steps.map((s) => s.id)),
  })),
  { href: flowHref(villagesSection), stages: villageSteps.map((s) => s.id) },
];

/** Hanya kelompok dimensi penugasan dan halaman sumber buktinya yang dapat dibuka pemeriksa. */
export function reviewerDimension(role?: string) {
  const reviewer = reviewerFor(role);
  return reviewer && dimensions.find((d) => "D" + d.no === reviewer.code);
}

export const dimensionHome = (dimension: MonevDimension) => monevHref(dimension, dimension.groups[0]);

export function reviewerCanOpen(dimension: MonevDimension, href: string) {
  if (["/dashboard", "/kotak-masuk", "/persetujuan", recapHref].includes(href)) return true;
  if (dimension.groups.some((group) => href === monevHref(dimension, group))) return true;
  if (href === flowHref(villagesSection)) return ["01", "02"].includes(dimension.no);
  return Object.entries(handledAt).some(([id, source]) => id.startsWith("D" + dimension.no) && source === href);
}

export type MenuSource = Pick<AppState, "stages" | "instrumentSteps">;
export function menuFor(role: Role, { stages, instrumentSteps }: MenuSource): readonly MenuSection[] {
  if (role === "Admin KSKK") return adminMenu;
  const dimension = reviewerDimension(role);
  if (dimension) return build([entry("dashboard"), entry("persetujuan")], new Set(dimension.groups.map((group) => group.id)));
  const actor: Profile = { id: "", name: "", role, opdId: "*", active: true };
  const involves = (...codes: (StageRole | null)[]) =>
    codes.some((code) => !!code && hasStageRole(actor, code, "*", true));
  const duties = new Set(
    stages.filter((s) => involves(s.author, s.verifier, s.approver)).map((s) => s.id),
  );
  const modules = roleModules[role as StaffRole];
  const opens = (path: string) => modules.includes(`/${path}`);
  const groups = new Set([
    ...instrumentSteps.filter((s) => s.active && involves(s.author, s.approver)).map((s) => s.groupId),
    ...Object.keys(recordedIn)
      .filter((id) => recordedIn[id].some((stage) => duties.has(stage)))
      .map(groupOf),
    ...Object.keys(handledAt)
      .filter((id) => modules.includes(handledAt[id]))
      .map(groupOf),
  ]);
  const pages = new Set(
    documentPages.filter((page) => page.stages.some((id) => duties.has(id))).map((page) => page.href),
  );
  const links = (key: string, hrefs: { has: (href: string) => boolean }, ...more: Page[]): Entry => ({
    ...entry(key),
    children: [...(entry(key).children ?? []).filter((c) => hrefs.has(c.href)), ...more],
  });
  const modulePage = (path: string, group: string): Entry[] =>
    opens(path)
      ? [{ key: path, group, path, label: moduleLabels[path], icon: entries.find((e) => e.key === path)?.icon ?? "eb" }]
      : [];
  const moduleLink = (path: string, label = moduleLabels[path]) =>
    opens(path) ? [{ label, href: `/${path}` }] : [];
  const evaluation = links("evaluasi", new Set(modules));
  return build(
    [
      ...(role === "Tim Penyusun Renja" ? teamWorkspace : workspace),
      ...entries.filter((e) => e.group === "Tahapan Kegiatan" && role !== "Tim Penyusun Renja"),
      links("perencanaan", pages, ...moduleLink("perencanaan", "ROK & Tonggak Capaian")),
      links("penganggaran", pages),
      links("pengadaan", new Set(), ...moduleLink("pengadaan")),
      links("apip", new Set(), ...moduleLink("apip")),
      ...modulePage("monitoring", followUp),
      ...modulePage("early-warning", followUp),
      ...(evaluation.children?.length ? [evaluation] : []),
      ...modulePage("scorecard", followUp),
      ...modulePage("laporan", followUp),
      ...modulePage("opd", "Sistem"),
      ...modulePage("pengaturan", "Sistem"),
    ],
    groups,
  );
}
/** "D04.01.03" → "D04.01". */
const groupOf = (stepId: string) => stepId.slice(0, 6);

const locate = (menu: readonly MenuSection[], matches: (item: MenuItem) => boolean) => {
  for (const section of menu)
    for (const item of section.items) if (matches(item)) return { section, item };
  return null;
};
/** Halaman yang dibuka tautan ini, termasuk tab-nya. */
export const pagesOf = (link: MenuLink): readonly Page[] => link.tabs ?? [link];
/** Semua halaman butir menu: tautannya, tab-nya, dan isi submenunya. */
export const itemPages = (item: MenuItem): readonly Page[] => [
  ...(item.href ? pagesOf({ ...item, href: item.href }) : []),
  ...(item.blocks ?? []).flatMap((block) => block.links.flatMap(pagesOf)),
];
const holds = (href: string) => (item: MenuItem) => itemPages(item).some((page) => page.href === href);
/** Tab halaman ini: halaman sejenis dari tautan menu yang membukanya. */
export function tabsOf(menu: readonly MenuSection[], href: string) {
  for (const { items } of menu)
    for (const item of items)
      for (const link of [item, ...(item.blocks ?? []).flatMap((block) => block.links)])
        if (link.tabs?.some((tab) => tab.href === href)) return { label: link.label, tabs: link.tabs };
  return null;
}
/**
 * Letak halaman di menu role ini. Halaman data yang tidak ada di menunya (mis. Target PAD untuk operator)
 * mengikuti butir yang menaunginya di menu administrator, lalu halaman utama modulnya.
 */
export function placeOf(menu: readonly MenuSection[], href: string, module: string) {
  const parent = locate(adminMenu, holds(href))?.item.key;
  return (
    locate(menu, holds(href)) ??
    locate(menu, (item) => item.key === parent) ??
    locate(menu, holds(`/${module}`))
  );
}

const pageLabels = new Map([
  ...Object.keys(moduleLabels).map((path) => [`/${path}`, moduleLabels[path]] as const),
  ...entries.flatMap((e) => e.children ?? []).map((link) => [link.href, link.label] as const),
  ["/alur-kerja?timeline=penganggaran", "Timeline Penganggaran"] as const,
]);
export const pageLabel = (href: string) => pageLabels.get(href) ?? href;
/** Halaman terkait yang dapat ditawarkan; Tim Penyusun Renja hanya diarahkan ke halaman kerjanya. */
const teamPages = [...teamWorkspace.map((e) => `/${e.path}`), planningDocumentsHref];
export const visiblePages = (role: Role, hrefs: readonly string[]) =>
  hrefs.filter((href) => role !== "Tim Penyusun Renja" || teamPages.includes(href));
