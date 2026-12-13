// Menu samping per role, sesuai peta submenu KSKK: Ruang Kerja, Instrumen Monev, Monitoring, Evaluasi, dan
// Sistem. Setiap dimensi instrumen menaungi kelompoknya serta modul data yang sudah ada (pengadaan, aset,
// PAD/BERPADU, dan seterusnya), sehingga halaman lama tetap terjangkau.
import navigation from "./navigation.json";
import { flowHref, flowPages, villagesSection } from "@/lib/kskk/flows";
import { dimensions, monevHref } from "@/lib/kskk/monev-catalog";
import { planningDocumentsHref } from "@/lib/kskk/workflow";
import type { Role } from "@/lib/supabase/types";

export type MenuLink = { label: string; href: string };
export type MenuItem = {
  key: string;
  label: string;
  /** Kode ikon, atau nomor dimensi instrumen. */
  icon: string;
  /** Tautan langsung; butir lain membuka submenunya. */
  href?: string;
  /** Isi submenu. Halaman data di bawah kelompok instrumen diberi judul modulnya. */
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
  children?: MenuLink[];
};

/** Nama halaman utama setiap modul. */
export const moduleLabels: Record<string, string> = {
  dashboard: "Dasbor",
  "kotak-masuk": "Kotak Masuk",
  "alur-kerja": "Alur Kerja KSKK",
  kalender: "Kalender KSKK",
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
const sectionLabels = ["Ruang Kerja", instrumentLabel, "Monitoring", "Evaluasi", "Sistem"];
/** `groups` membatasi kelompok instrumen yang tampil; tanpa itu seluruh 36 kelompok. */
function build(entries: readonly Entry[], groups?: readonly string[]): MenuSection[] {
  const instrument = dimensions.flatMap((dimension): MenuItem[] => {
    const links = dimension.groups
      .filter((group) => !groups || groups.includes(group.id))
      .map((group) => ({ label: group.title, href: monevHref(dimension, group) }));
    if (!links.length) return [];
    const data = entries
      .filter((e) => e.group === dimension.no)
      .map((e) => ({ label: e.label, links: e.children ?? [] }));
    return [
      {
        key: `dimensi-${dimension.no}`,
        label: dimension.title,
        icon: dimension.no,
        blocks: [{ links }, ...data],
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
                children
                  ? { key, label, icon, blocks: [{ links: children }] }
                  : { key, label, icon, href: `/${path}` },
              ),
    }))
    .filter((section) => section.items.length);
}

const entries: readonly Entry[] = navigation;
const entry = (key: string) => entries.find((e) => e.key === key)!;
const workspace = entries.filter((e) => e.group === "Ruang Kerja");
/** Halaman kerja dokumen tahapan, satu-satunya halaman ?section= yang juga ada di menu role lain. */
const documentPages = [
  planningDocumentsHref,
  ...flowPages.map((page) => flowHref(page.id)),
  flowHref(villagesSection),
];
const withPages = (key: string, hrefs: readonly string[], ...more: MenuLink[]): Entry => ({
  ...entry(key),
  children: [...(entry(key).children ?? []).filter((c) => hrefs.includes(c.href)), ...more],
});
const modulePage = (path: string, group: string): Entry => ({
  key: path,
  group,
  path,
  label: moduleLabels[path],
  icon: entries.find((e) => e.key === path)?.icon ?? "eb",
});
const moduleLink = (path: string) => ({ label: moduleLabels[path], href: `/${path}` });

const adminMenu = build(entries);
const roleMenu = build([
  ...workspace,
  withPages("perencanaan", documentPages, {
    label: "ROK & Tonggak Capaian",
    href: "/perencanaan",
  }),
  withPages("penganggaran", documentPages),
  withPages("pengadaan", [], moduleLink("pengadaan")),
  withPages("apip", [], moduleLink("apip")),
  modulePage("monitoring", "Monitoring"),
  modulePage("early-warning", "Monitoring"),
  entry("evaluasi"),
  modulePage("scorecard", "Evaluasi"),
  modulePage("laporan", "Evaluasi"),
  modulePage("opd", "Sistem"),
  modulePage("pengaturan", "Sistem"),
]);
/** Tim Penyusun Renja hanya bekerja pada alur Renja PD-nya. */
const teamMenu = build(
  [...workspace, withPages("perencanaan", [planningDocumentsHref])],
  ["D01.04"],
);
export const menuFor = (role: Role): readonly MenuSection[] =>
  role === "Admin KSKK" ? adminMenu : role === "Tim Penyusun Renja" ? teamMenu : roleMenu;

const locate = (menu: readonly MenuSection[], matches: (item: MenuItem) => boolean) => {
  for (const section of menu)
    for (const item of section.items) if (matches(item)) return { section, item };
  return null;
};
const holds = (href: string) => (item: MenuItem) =>
  item.href === href ||
  !!item.blocks?.some((block) => block.links.some((link) => link.href === href));
/**
 * Letak halaman di menu role ini. Halaman data yang tidak ada di menunya (mis. Target PAD untuk operator)
 * mengikuti butir yang menaunginya di menu administrator, lalu halaman utama modulnya.
 */
export function placeOf(role: Role, href: string, module: string) {
  const menu = menuFor(role);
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
/** Halaman terkait yang dapat ditawarkan; Tim Penyusun Renja hanya diarahkan ke halaman di menunya. */
export const visiblePages = (role: Role, hrefs: readonly string[]) =>
  hrefs.filter((href) => menuFor(role) !== teamMenu || locate(teamMenu, holds(href)));
