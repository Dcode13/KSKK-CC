// Mengambil isi "TEMPLATE KSKK RINCI LENGKAP (Mode Evaluasi-Perencanaan).xlsm", sumber PDF KSKK 2027 Evaluasi dan
// Perencanaan, menjadi docs/prd/monev-kskk/tahapan-kskk-2027.json: 173 langkah, 738 tahapan, Temuan, dan Arti Istilah.
// Hanya XML di dalam berkas yang dibaca; makronya tidak dijalankan.
//
//   node scripts/import-tahapan-kskk.mjs "<berkas .xlsm>"
//
// Skrip berhenti dengan galat bila isi Excel tidak lagi sesuai dengan yang diperiksa di sini (rumus status dan nilai,
// bentuk rumus tanggal, penomoran tahap, jumlah di lembar Menu), supaya perubahan Excel tidak terbawa diam-diam.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename } from "node:path";
import { inflateRawSync } from "node:zlib";

const source = process.argv[2];
if (!source) throw new Error('Pemakaian: node scripts/import-tahapan-kskk.mjs "<berkas .xlsm>"');
const output = new URL("../docs/prd/monev-kskk/tahapan-kskk-2027.json", import.meta.url);
const catalog = JSON.parse(readFileSync(new URL("../src/lib/kskk/monev-steps.json", import.meta.url), "utf8"));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

/** Isi berkas di dalam zip. */
function unzip(buffer) {
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end--;
  check(end >= 0, "Berkas bukan zip Excel.");
  const files = new Map();
  let at = buffer.readUInt32LE(end + 16);
  for (let i = buffer.readUInt16LE(end + 10); i > 0; i--) {
    check(buffer.readUInt32LE(at) === 0x02014b50, "Direktori zip rusak.");
    const nameLength = buffer.readUInt16LE(at + 28);
    const local = buffer.readUInt32LE(at + 42);
    files.set(buffer.toString("utf8", at + 46, at + 46 + nameLength), {
      method: buffer.readUInt16LE(at + 10),
      size: buffer.readUInt32LE(at + 20),
      start: local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28),
    });
    at += 46 + nameLength + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
  }
  return (name) => {
    const file = files.get(name);
    check(file, `${name} tidak ada di berkas.`);
    const data = buffer.subarray(file.start, file.start + file.size);
    return (file.method === 8 ? inflateRawSync(data) : data).toString("utf8");
  };
}

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text) =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : entities[name]);
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, k, v]) => [k, decode(v)]));
const texts = (xml) =>
  [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join("");
const inner = (xml, tag) => xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? "";

const buffer = readFileSync(source);
const read = unzip(buffer);
const shared = [...read("xl/sharedStrings.xml").matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
const styles = read("xl/styles.xml");
const fonts = [...inner(styles, "fonts").matchAll(/<font(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/font>)/g)].map(([, body = ""]) => ({
  italic: /<i\s*\/>|<i\s+val="(1|true)"\s*\/>/.test(body),
  color: body.match(/<color\s[^>]*rgb="([0-9A-F]+)"/i)?.[1]?.toUpperCase() ?? null,
}));
const cellFonts = [...inner(styles, "cellXfs").matchAll(/<xf\s([^>]*?)\/?>/g)].map(([, tag]) => fonts[Number(attributes(tag).fontId ?? 0)]);
const workbook = read("xl/workbook.xml");
const relations = Object.fromEntries(
  [...read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s([^>]*?)\/?>/g)].map(([, tag]) => {
    const { Id, Target } = attributes(tag);
    return [Id, Target.startsWith("/") ? Target.slice(1) : `xl/${Target}`];
  }),
);
const sheetFiles = Object.fromEntries(
  [...workbook.matchAll(/<sheet\s([^>]*?)\/?>/g)].map(([, tag]) => {
    const a = attributes(tag);
    return [a.name, relations[a["r:id"]]];
  }),
);
const names = Object.fromEntries(
  [...workbook.matchAll(/<definedName\s([^>]*?)>([\s\S]*?)<\/definedName>/g)].map(([, tag, body]) => [attributes(tag).name, decode(body)]),
);

/** Sel satu lembar per alamat ("F10"): nilai tersimpan, rumus, dan huruf miring cokelat (tanggal usulan). */
function sheet(name) {
  const file = sheetFiles[name];
  check(file, `Lembar ${name} tidak ada.`);
  const cells = new Map();
  for (const [, tag, body = ""] of read(file).matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const a = attributes(tag);
    const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
    const value =
      a.t === "s" ? shared[Number(v)]
      : a.t === "inlineStr" ? texts(body)
      : a.t === "str" || a.t === "e" ? (v === undefined ? null : decode(v))
      : a.t === "b" ? v === "1"
      : v === undefined ? null : Number(v);
    const font = cellFonts[Number(a.s ?? 0)];
    cells.set(a.r, {
      value,
      text: a.t === "s" || a.t === "inlineStr" || a.t === "str",
      formula: body.match(/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/)?.[1] ?? null,
      proposed: !!font?.italic && font.color === "FF8A5200",
    });
  }
  const at = (column, row) => cells.get(`${column}${row}`);
  const rows = [...new Set([...cells.keys()].map((ref) => Number(ref.match(/\d+/)[0])))].sort((a, b) => a - b);
  return { at, rows, formula: (column, row) => (at(column, row)?.formula ? decode(at(column, row).formula) : null) };
}

/** Teks sel tanpa spasi di ujung; sel kosong menjadi null. Rujukan sel yang tertinggal sebagai teks dicatat dan dikosongkan. */
const leftovers = [];
function text(page, column, row, where) {
  const value = page.at(column, row)?.value;
  if (value === null || value === undefined || value === "") return null;
  const trimmed = String(value).trim();
  if (/^'[^']+'![A-Z]+\d+(:[A-Z]+\d+)?$/.test(trimmed)) {
    leftovers.push(`${where}, kolom ${page.at(column, 4)?.value ?? column}: berisi rujukan sel ${trimmed}, bukan teks; dianggap kosong.`);
    return null;
  }
  return trimmed || null;
}
const serialDate = (serial) => new Date(Date.UTC(1899, 11, 30) + serial * 864e5).toISOString().slice(0, 10);
const findingsIn = (note) => [...(note ?? "").matchAll(/Temuan no\. (\d+)/g)].map((m) => Number(m[1]));

// Isian Awal: masukan yang menjadi dasar tanggal batas.
const start = sheet("Isian Awal");
const inputRows = {
  tahun: 5, opd: 6, pelantikan: 7, paket: 8, pemenang: 9, kontrak: 10, spmk: 11, selesai: 12, pemeliharaan: 13,
  unitLayanan: 14, lhp: 15,
};
const inputTypes = { tahun: "tahun", opd: "teks", paket: "teks", unitLayanan: "teks", pemeliharaan: "hari" };
const inputs = Object.entries(inputRows).map(([key, row]) => ({
  key,
  type: inputTypes[key] ?? "tanggal",
  label: text(start, "B", row, `Isian Awal baris ${row}`),
  note: text(start, "D", row, `Isian Awal baris ${row}`),
}));
const anchorOf = Object.fromEntries(Object.entries(inputRows).map(([key, row]) => [row, key]));
const sample = Object.fromEntries(Object.entries(inputRows).map(([key, row]) => [key, start.at("C", row)?.value ?? null]));
check(typeof sample.tahun === "number" && typeof sample.pelantikan === "number", "Isian Awal harus berisi tahun dan tanggal pelantikan.");
for (const key of ["pemenang", "kontrak", "spmk", "selesai", "pemeliharaan", "lhp"])
  check(sample[key] === null, `Isian Awal ${key} harus kosong supaya tanggal tersimpan dapat diperiksa.`);

const instructions = [];
const dimensionNotes = {};
{
  let current = null;
  for (const row of start.rows.filter((r) => r > 16)) {
    const line = text(start, "B", row, `Isian Awal baris ${row}`);
    if (!line) continue;
    const heading = line.match(/^Catatan Dimensi (\d+):/);
    if (heading) current = dimensionNotes[Number(heading[1])] = [];
    else if (line === "Cara mengisi") current = instructions;
    else current?.push(line);
  }
}

// Rumus tanggal batas tahapan menjadi aturan. Bentuk lain menghentikan skrip.
const cell = (n) => `'Isian Awal'!\\$C\\$${n}`;
const anchor = (n) => {
  check(anchorOf[n], `Rumus merujuk Isian Awal baris ${n} yang tidak dikenal.`);
  return anchorOf[n];
};
const patterns = [
  [new RegExp(`^DATE\\(${cell(5)},(\\d+),(\\d+)\\)$`), (m) => ({ kind: "date", month: Number(m[1]), day: Number(m[2]) })],
  [new RegExp(`^${cell("(\\d+)")}\\+(-?\\d+)$`), (m) => ({ kind: "days", from: anchor(m[1]), days: Number(m[2]) })],
  [new RegExp(`^IF\\(${cell("(\\d+)")}="","",${cell("\\1")}\\+(-?\\d+)\\)$`), (m) => ({ kind: "days", from: anchor(m[1]), days: Number(m[2]) })],
  [new RegExp(`^EDATE\\(${cell("(\\d+)")},(\\d+)\\)$`), (m) => ({ kind: "months", from: anchor(m[1]), months: Number(m[2]) })],
  [new RegExp(`^IF\\(${cell("(\\d+)")}="","",WORKDAY\\(${cell("\\1")},(\\d+)\\)\\)$`), (m) => ({ kind: "workdays", from: anchor(m[1]), days: Number(m[2]) })],
  [
    new RegExp(`^IF\\(OR\\(${cell("(\\d+)")}="",${cell("(\\d+)")}=""\\),"",ROUND\\(${cell("\\1")}\\+\\(${cell("\\2")}-${cell("\\1")}\\)\\*(\\d+)/100,0\\)\\)$`),
    (m) => ({ kind: "share", from: anchor(m[1]), to: anchor(m[2]), percent: Number(m[3]) }),
  ],
  [
    new RegExp(`^IF\\(OR\\(${cell("(\\d+)")}="",${cell("(\\d+)")}=""\\),"",${cell("\\1")}\\+${cell("\\2")}\\+(-?\\d+)\\)$`),
    (m) => ({ kind: "days", from: anchor(m[1]), plus: anchor(m[2]), days: Number(m[3]) }),
  ],
];
function dueRule(formula, where) {
  for (const [pattern, make] of patterns) {
    const match = formula.match(pattern);
    if (match) return make(match);
  }
  throw new Error(`${where}: rumus tanggal tidak dikenal: ${formula}`);
}
/** Tanggal aturan untuk isian contoh di Excel; aturan dari tanggal paket atau LHP kosong karena masukannya kosong. */
function sampleDue(rule) {
  const from = rule.kind === "date" ? null : sample[rule.from];
  if (rule.kind !== "date" && from === null) return null;
  if (rule.kind === "date") return new Date(Date.UTC(sample.tahun, rule.month - 1, rule.day)).toISOString().slice(0, 10);
  if (rule.kind === "days" && !rule.plus) return serialDate(from + rule.days);
  if (rule.kind === "months") {
    const date = new Date(Date.UTC(1899, 11, 30) + from * 864e5);
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + rule.months + 1, 0)).getUTCDate();
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + rule.months, Math.min(date.getUTCDate(), last))).toISOString().slice(0, 10);
  }
  throw new Error(`Aturan ${rule.kind} dari ${rule.from} tidak dapat diperiksa dengan isian contoh.`);
}

// Lembar Menu: nama dimensi dan jumlah langkah serta tahapannya.
const menu = sheet("Menu");
const dimensionTitles = {};
for (const row of menu.rows) {
  const title = text(menu, "B", row, `Menu baris ${row}`)?.match(/^(\d)\. (.+)$/);
  const counts = text(menu, "C", row, `Menu baris ${row}`)?.match(/^(\d+) langkah, (\d+) tahapan$/);
  if (title && counts) dimensionTitles[Number(title[1])] = { title: title[2], steps: Number(counts[1]), stages: Number(counts[2]) };
}
const modes = [text(menu, "H", 4, "Menu"), text(menu, "H", 5, "Menu"), text(menu, "H", 6, "Menu")];
check(
  modes.join("|") === "Evaluasi tahun berjalan|Perencanaan tahun berikutnya|Semua" &&
    names.KSKK_LimaAktif === "AND(ISNUMBER(KSKK_Pelantikan),KSKK_Tahun>=YEAR(KSKK_Pelantikan),KSKK_Tahun<=YEAR(KSKK_Pelantikan+214))",
  "Pilihan mode atau aturan langkah lima tahunan di Excel berubah.",
);

// Langkah web dicocokkan lewat dimensi dan nama.
const normal = (s) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const webSteps = new Map(Object.values(catalog).flat().map((step) => [`${Number(step.id.slice(1, 3))}|${normal(step.name)}`, step.id]));
const stepStates = {};
const stageStates = {};
const dueDates = {};
const dimensions = [];
for (let no = 1; no <= 9; no++) {
  const page = sheet(`Dim.${no}`);
  const steps = [];
  let section = null;
  for (const row of page.rows.filter((r) => r > 4)) {
    const label = text(page, "A", row, `Dim.${no} baris ${row}`);
    if (!label) continue;
    const name = text(page, "B", row, `Dim.${no} baris ${row}`);
    if (!name) {
      section = label;
      continue;
    }
    const where = `Dim.${no} no. ${label}`;
    const teamNote = text(page, "N", row, where);
    const common = { row, no: label, name };
    if (!label.includes(".")) {
      const stepId = webSteps.get(`${no}|${normal(name)}`);
      check(stepId, `${where} "${name}" tidak ada di monev-steps.json.`);
      steps.push({
        stepId, ...common, section,
        variable: text(page, "C", row, where),
        evidence: text(page, "D", row, where),
        deadline: text(page, "E", row, where),
        target: text(page, "G", row, where),
        responsible: text(page, "H", row, where),
        basis: text(page, "I", row, where),
        orientation: text(page, "P", row, where),
        teamNote, findings: findingsIn(teamNote), stages: [],
      });
      stepStates[stepId] = page.at("M", row)?.value ?? null;
      continue;
    }
    const step = steps.at(-1);
    check(page.at("A", row).text, `${where}: nomor tahap tersimpan sebagai angka, bukan teks.`);
    check(label === `${step?.no}.${step?.stages.length + 1}`, `${where}: nomor tahap tidak berurutan di bawah langkah ${step?.no}.`);
    const formula = page.formula("F", row);
    const dueDate = formula ? dueRule(formula, where) : null;
    const stored = page.at("F", row)?.value;
    const actual = typeof stored === "number" ? serialDate(stored) : null;
    if (dueDate) check(sampleDue(dueDate) === actual, `${where}: aturan tanggal menghasilkan ${sampleDue(dueDate)}, Excel menyimpan ${actual}.`);
    else check(actual === null, `${where}: tanggal batas tanpa rumus.`);
    const stage = {
      id: `${step.stepId}-${step.stages.length + 1}`, ...common,
      output: text(page, "D", row, where),
      deadline: text(page, "E", row, where),
      dueDate,
      proposedDate: !!page.at("F", row)?.proposed,
      responsible: text(page, "H", row, where),
      basis: text(page, "I", row, where),
      final: text(page, "I", row, where) === "Instrumen",
      conditional: /, bila\b|\sbila\s/.test(name),
      teamNote, findings: findingsIn(teamNote),
    };
    step.stages.push(stage);
    stageStates[stage.id] = page.at("M", row)?.value ?? null;
    dueDates[stage.id] = actual;
  }
  // Rumus status, nilai, dan tanggal langkah harus sama untuk setiap langkah: inilah aturan yang dicatat di JSON.
  for (const step of steps) {
    const [a, b, n, r] = [step.row + 1, step.row + step.stages.length, step.stages.length, step.row];
    const finals = step.stages.filter((s) => s.final);
    check(finals.length === 1, `Dim.${no} no. ${step.no}: harus ada tepat satu tahap berdasar Instrumen.`);
    check(
      page.formula("M", r) === `IF(COUNT(J${a}:J${b})=${n},"Selesai",IF(COUNTIF(M${a}:M${b},"Lewat batas")>0,"Lewat batas",IF(COUNT(J${a}:J${b})=0,IF(COUNTIF(M${a}:M${b},"Belum diisi")>0,"Belum diisi","Belum mulai"),"Berjalan")))` &&
        page.formula("Q", r) === `IF(NOT(ISNUMBER(F${r})),"",IF(COUNT(J${a}:J${b})=${n},IF(MAX(J${a}:J${b})<=F${r},100,IF(MAX(J${a}:J${b})-F${r}<=7,50,0)),IF(AND(TODAY()-F${r}>7,YEAR(F${r})>=KSKK_Tahun),0,"")))` &&
        [null, `F${finals[0].row}`].includes(page.formula("F", r)) &&
        !!page.at("F", r)?.proposed === finals[0].proposedDate,
      `Dim.${no} no. ${step.no}: rumus status, nilai, atau tanggal langkah berbeda dari langkah lain.`,
    );
    for (const stage of step.stages)
      check(
        page.formula("M", stage.row) === `IF(J${stage.row}<>"",IF(AND(F${stage.row}<>"",J${stage.row}>F${stage.row}),"Selesai, terlambat","Selesai"),IF(AND(F${stage.row}<>"",F${stage.row}<TODAY()),IF(YEAR(F${stage.row})<'Isian Awal'!$C$5,"Belum diisi","Lewat batas"),"Belum"))`,
        `Dim.${no} no. ${stage.no}: rumus status tahap berbeda dari tahap lain.`,
      );
  }
  const expected = dimensionTitles[no];
  const stages = steps.reduce((sum, s) => sum + s.stages.length, 0);
  check(expected?.steps === steps.length && expected.stages === stages, `Dim.${no}: ${steps.length} langkah dan ${stages} tahapan, Menu menulis ${expected?.steps} dan ${expected?.stages}.`);
  dimensions.push({ no, title: expected.title, notes: dimensionNotes[no] ?? [], steps });
}
const allSteps = dimensions.flatMap((d) => d.steps);
check(new Set(allSteps.map((s) => s.stepId)).size === webSteps.size, "Tidak semua langkah monev-steps.json ada di Excel.");

// Ringkasan menurut perhitungan terakhir Excel, untuk menguji fungsi status nanti.
const summaryPage = sheet("Ringkasan");
const stateNames = ["Selesai", "Berjalan", "Lewat batas", "Belum mulai", "Belum diisi"];
const summary = summaryPage.rows
  .filter((row) => /^\d$/.test(String(summaryPage.at("A", row)?.value ?? "")) && summaryPage.at("C", row))
  .slice(0, 9)
  .map((row) => ({
    dimension: Number(summaryPage.at("A", row).value),
    ...Object.fromEntries(stateNames.map((state, i) => [state, Number(summaryPage.at("DEFGH"[i], row).value)])),
  }));
for (const line of summary) {
  const states = dimensions[line.dimension - 1].steps.map((s) => stepStates[s.stepId]);
  for (const state of stateNames)
    check(states.filter((s) => s === state).length === line[state], `Ringkasan Dim.${line.dimension} ${state} tidak sama dengan status langkahnya.`);
}

// Temuan dan Arti Istilah.
const findingsPage = sheet("Temuan");
const findings = [];
{
  let section = null;
  for (const row of findingsPage.rows.filter((r) => r > 4)) {
    const label = text(findingsPage, "A", row, `Temuan baris ${row}`);
    if (!label) continue;
    if (!text(findingsPage, "B", row, `Temuan baris ${row}`)) {
      section = label;
      continue;
    }
    const where = `Temuan no. ${label}`;
    findings.push({
      no: Number(label), section,
      title: text(findingsPage, "B", row, where),
      explanation: text(findingsPage, "C", row, where),
      question: text(findingsPage, "D", row, where),
      teamAnswer: text(findingsPage, "E", row, where),
      references: "FGHIJ".split("").map((c) => text(findingsPage, c, row, where)).filter(Boolean),
    });
  }
}
check(findings.map((f) => f.no).join() === Array.from({ length: findings.length }, (_, i) => i + 1).join(), "Nomor Temuan tidak berurutan.");
check(menu.rows.some((row) => text(menu, "C", row, "Menu") === `${findings.length} temuan yang membutuhkan penjelasan`), "Jumlah Temuan berbeda dari Menu.");
for (const step of allSteps)
  for (const n of [...step.findings, ...step.stages.flatMap((s) => s.findings)])
    check(n >= 1 && n <= findings.length, `Dim langkah ${step.no} merujuk Temuan no. ${n} yang tidak ada.`);

const glossaryPage = sheet("Arti Istilah");
const glossary = [];
{
  let section = null;
  for (const row of glossaryPage.rows.filter((r) => r > 3)) {
    const term = text(glossaryPage, "A", row, `Arti Istilah baris ${row}`);
    if (!term) continue;
    const meaning = text(glossaryPage, "C", row, `Arti Istilah baris ${row}`);
    if (!meaning) section = term;
    else if (term !== "Istilah")
      glossary.push({
        section, term,
        expansion: text(glossaryPage, "B", row, `Arti Istilah ${term}`),
        meaning,
        reference: text(glossaryPage, "D", row, `Arti Istilah ${term}`),
      });
  }
}
const abbreviations = glossary.filter((g) => g.section === "Singkatan dan istilah").length;
check(menu.rows.some((row) => text(menu, "C", row, "Menu") === `${abbreviations} singkatan dan istilah`), "Jumlah istilah berbeda dari Menu.");

const modified = read("docProps/core.xml").match(/<dcterms:modified[^>]*>([^<]+)</)?.[1] ?? null;
const result = {
  sourceFile: basename(source),
  sourceSha256: createHash("sha256").update(buffer).digest("hex"),
  sourceModified: modified,
  status: "DRAF_UNTUK_KOREKSI_TIM",
  notes: [
    "Diambil dengan scripts/import-tahapan-kskk.mjs. Jangan diubah manual; jalankan ulang skrip bila Excel berubah.",
    "stepId adalah id langkah di src/lib/kskk/monev-steps.json, dicocokkan lewat dimensi dan nama.",
    "final menandai tahap hasil akhir (Dasar: Instrumen), satu per langkah. Tanggal batas langkah sama dengan tanggal tahap ini.",
    "dueDate adalah aturan tanggal batas dari rumus Excel. date: tanggal di tahun pengisian. days/months/workdays: dihitung dari masukan Isian Awal (inputs); plus menambahkan masukan lain dalam hari. share: from + (to - from) × percent / 100, dibulatkan. Hari kerja Senin–Jumat tanpa hari libur. Tanggal kosong bila masukannya kosong.",
    "proposedDate menandai tanggal bercetak miring cokelat di Excel: tanggal usulan, belum ada di dokumen resmi.",
    "conditional menandai tahap bertanda \"bila\". Bila tidak terjadi, Excel meminta tanggal diisi dan Kendala ditulis \"Tidak ada\".",
    "Petunjuk Excel: yang dinilai hasil akhir setiap langkah. Rumus Excel menghitung status Selesai dan Nilai Kecepatan dari semua tahap (lihat rules); berbeda pada langkah yang punya tahap sesudah hasil akhir.",
    ...leftovers,
  ],
  inputs,
  modes: [
    { label: modes[0], orientations: ["Pelaksanaan", "Pertanggungjawaban"] },
    { label: modes[1], orientations: ["Perencanaan"], fiveYear: "Lima tahunan juga tampil bila tahun pengisian antara tahun pelantikan dan tahun (pelantikan + 214 hari)." },
    { label: modes[2], orientations: ["Lima tahunan", "Perencanaan", "Pelaksanaan", "Pertanggungjawaban"] },
  ],
  rules: {
    stageState:
      "Bertanggal selesai: Selesai, atau \"Selesai, terlambat\" bila melewati tanggal batas. Belum bertanggal dan tanggal batas sudah lewat: \"Belum diisi\" bila tanggal batas di tahun sebelum tahun pengisian, selain itu \"Lewat batas\". Lainnya: Belum.",
    stepState:
      "Semua tahap bertanggal: Selesai. Ada tahap Lewat batas: Lewat batas. Belum ada tahap bertanggal: Belum diisi bila ada tahap Belum diisi, selain itu Belum mulai. Lainnya: Berjalan.",
    speed:
      "Hanya bila langkah punya tanggal batas. Semua tahap bertanggal: 100 bila tanggal selesai terakhir tidak melewati batas, 50 bila terlambat paling lama 7 hari, selain itu 0. Belum selesai: 0 bila batas sudah lewat lebih dari 7 hari dan batas tidak sebelum tahun pengisian; selain itu belum ada nilai.",
  },
  instructions,
  dimensions,
  findings,
  glossary,
  snapshot: {
    note: "Tanggal batas dan status menurut perhitungan terakhir Excel dengan isian contoh; tanggal hari itu diperkirakan dari sourceModified.",
    inputs: { tahun: sample.tahun, pelantikan: serialDate(sample.pelantikan) },
    summary,
    dueDates,
    stepStates,
    stageStates,
  },
};
writeFileSync(output, JSON.stringify(result, null, 2) + "\n");
const stageCount = allSteps.reduce((sum, s) => sum + s.stages.length, 0);
console.log(`${allSteps.length} langkah, ${stageCount} tahapan, ${findings.length} temuan, ${glossary.length} istilah → ${output.pathname}`);
