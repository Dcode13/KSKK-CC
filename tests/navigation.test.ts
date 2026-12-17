import { test } from "node:test";
import assert from "node:assert/strict";
import navigation from "../src/components/sites/kskk/navigation.json";
import sections from "../src/components/sites/kskk/sections.json";
import sectionData from "../src/components/sites/kskk/section-data.json";
import { flowHref, flowPages, villagesSection } from "../src/lib/kskk/flows";
import { planningDocumentsHref } from "../src/lib/kskk/workflow";

const titles: Record<string, unknown> = sections;
const tables: Record<string, unknown> = sectionData;

// Halaman dokumen tahapan punya komponen sendiri di CommandCenter; tautan ber-section lainnya dibuka AdminSection.
const ownPages = new Set(
  [planningDocumentsHref, ...flowPages.map((page) => flowHref(page.id)), flowHref(villagesSection)],
);

function parse(href: string) {
  const url = new URL(href, "https://kskk.local");
  return { module: url.pathname.slice(1), section: url.searchParams.get("section") };
}

// Pencarian yang sama dengan AdminSection di sections.tsx.
const hasTitle = (module: string, section: string) => !!(titles[`${module}:${section}`] ?? titles[section]);
const hasTable = (module: string, section: string) => !!tables[`/${module}?section=${section}`];

test("every submenu link in the menu has a title and a table", () => {
  const broken = navigation.flatMap((entry) =>
    (entry.children ?? []).flatMap(({ href }) => {
      const { module, section } = parse(href);
      if (!section || ownPages.has(`/${module}?section=${section}`)) return [];
      return [
        ...(hasTitle(module, section) ? [] : [`${href} tidak ada di sections.json`]),
        ...(hasTable(module, section) ? [] : [`${href} tidak ada di section-data.json`]),
      ];
    }),
  );
  assert.deepEqual(broken, []);
});

test("every submenu table has a title", () => {
  const untitled = Object.keys(tables).filter((key) => {
    const { module, section } = parse(key);
    return !section || !hasTitle(module, section);
  });
  assert.deepEqual(untitled, []);
});
