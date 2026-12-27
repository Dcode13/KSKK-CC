import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, planningGuide, type HelpContext } from "../src/components/sites/kskk/chatbot-help";
import { menuGuide } from "../src/components/sites/kskk/chatbot-pages";
import { itemPages, menuFor, uploadsHref } from "../src/components/sites/kskk/menu";
import { correctQuestion } from "../src/lib/kskk/chatbot-model";
import { instrumentStages } from "../e2e/support/supabase-mock";
import { flowHref } from "../src/lib/kskk/flows";
import { planningDocumentsHref } from "../src/lib/kskk/workflow";
import { roles, type InstrumentStep, type Role, type Stage } from "../src/lib/supabase/types";

const stage: Stage = {
  id: "rancangan-renja-pd", phase: "perencanaan", dimension: "01", reference: "", sort: 1,
  name: "Rancangan Awal Renja PD", output: "Dokumen", scope: "opd", author: "TIM_RENJA",
  verifier: null, approver: "KEPALA_OPD", yearOffset: -1, dueMonth: 3, dueDay: 1,
  dueNote: "", prerequisites: [], workspace: null,
};
const renstraStage: Stage = {
  ...stage, id: "renstra-rancangan-awal", name: "Penyusunan Rancangan Awal Renstra PD",
  author: "OPD", cycle: "periode", prerequisites: ["renstra-tim"],
};
const step: InstrumentStep = {
  id: "D04.01.01", groupId: "D04.01", dimension: "04", sort: 1, no: "1",
  name: "Standar Pelayanan Publik", evidence: "Lampiran standar terbaru", deadline: "Sesuai jadwal layanan",
  target: "Lengkap", variable: "", scope: "opd", author: "OPD", approver: "D04", frequency: "tahunan",
  objectLabel: "", yearOffset: 0, dueMonth: null, dueDay: null, active: true,
};
function context(role: Role, href = "/dashboard"): HelpContext {
  const menu = menuFor(role, { stages: [stage, renstraStage], instrumentSteps: [step] });
  return { menu, role, href, steps: [step], pending: 3 };
}
const operator = context("Operator OPD");

test("prompt Perencanaan dan Data hanya menawarkan halaman dan contoh sesuai peran", () => {
  for (const role of roles) {
    const ctx = { ...context(role), planning: true };
    const item = ctx.menu.flatMap((s) => s.items).find((i) => i.key === "dimensi-01");
    const guide = planningGuide(ctx);
    if (!item) {
      assert.equal(guide, undefined);
      continue;
    }
    assert.ok(guide);
    const overview = answer("Apa fungsi menu ini?", ctx);
    assert.match(overview.text, /Perencanaan dan Data/);
    assert.deepEqual(overview.links.map((p) => p.href), itemPages(item).map((p) => p.href));
    for (const q of guide.suggestions) {
      const response = answer(q, ctx);
      assert.doesNotMatch(response.text, /belum mengenali|tidak menemukan|Sebutkan nama/, role + " · " + q);
      assert.ok(response.links.length, role + " · " + q);
    }
  }
  assert.doesNotMatch(planningGuide(context("Tim Penyusun Renja"))!.suggestions.join(" "), /Renstra/);
  assert.match(planningGuide(context("Pemeriksa D01"))!.suggestions.join(" "), /memeriksa unggahan PD/);
});

test("panduan perencanaan mengenali pertanyaan singkat dan mempertahankan kelompok dokumen", () => {
  const ctx = { ...context("Admin KSKK", "/monitoring"), planning: true };
  const choices = answer("cara uplot di sini?", ctx);
  assert.ok(choices.suggestions.includes("Unggah Renstra PD"));
  assert.ok(choices.suggestions.includes("Unggah Data Sektoral"));
  assert.match(answer("Apa beda Renja dan Renstra?", ctx).text, /rencana strategis.*tahunan/);
  const sector = answer("Cara mengisi Data Sektoral", ctx);
  assert.equal(sector.correction, undefined);
  assert.equal(sector.links[0].href, flowHref("data-sektoral"));
  assert.match(sector.steps.join(" "), /indikator.*Pilih berkas/);
  const next = answer("Kapan tenggatnya?", { ...ctx, previousGroup: sector.planningGroup }, sector.topic);
  assert.match(next.text, /Tenggat Data Sektoral/);
  assert.match(next.steps[0], /D01\.06\.01/);
  assert.match(answer("Tahapan RPJMD", ctx).steps[0], /Pembentukan Tim Penyusun RPJMD/);
  assert.match(answer("Bukti RKPD", ctx).steps[0], /D01\.03\.01/);
  assert.match(answer("Tenggat Pokir DPRD", ctx).steps[0], /D01\.05\.01/);
  assert.match(answer("bagiaimana car a uplot renstra pd", ctx).steps.join(" "), /Renstra PD.*Unggah dokumen/);
});

function planning(role: Role, href = "/dashboard"): HelpContext {
  return { ...context(role, href), planning: true, stages: [stage, renstraStage], year: "2027",
    instrumentStages: instrumentStages("D01") as HelpContext["instrumentStages"] };
}

test("Perencanaan dan Data menjawab siapa, kapan, bukti, urutan dan istilah per langkah", () => {
  const ctx = planning("Admin KSKK");
  const who = answer("siapa yng tanda tangan sk tim renja", ctx);
  assert.match(who.correction!, /^Siapa yang tanda tangan/);
  assert.match(who.text, /D01\.04\.02.*\nPenanggung jawab · Kepala PD/);
  assert.ok(who.steps.some((s) => s.includes(" — ")));
  // Pertanyaan lanjutan tanpa nama dokumen tetap membahas langkah yang sama.
  const follow = (q: string) => answer(q, { ...ctx, previousGroup: who.planningGroup, previousStep: who.planningStep }, who.topic);
  assert.match(follow("Kapan tenggatnya?").text, /D01\.04\.02.*\nTenggat · Paling lambat 15 Februari N-1[^]*berarti 2026/);
  assert.match(follow("Apa buktinya?").text, /SK Tim Penyusun Renja/);
  assert.match(follow("Langkah berikutnya apa?").text, /Setelah Pembentukan Tim[^]*D01\.04\.03/);
  const forum = answer("kapan musrenbang", ctx);
  assert.deepEqual(forum.steps.map((s) => s.slice(0, 9)), ["D01.01.04", "D01.03.05"]);
  assert.equal(answer("bukti apa saja untuk pokir", ctx).steps.length, 3);
  assert.match(answer("apa itu musrenbang", ctx).text, /Musyawarah Perencanaan Pembangunan/);
  assert.match(answer("beda rkpd dan renja", ctx).text, /RKPD adalah[^]*Renja PD adalah/);
  assert.match(answer("setelah rancangan awal renja apa", ctx).text, /Forum Konsultasi Publik/);
  assert.match(answer("dasar hukum renja", ctx).text, /Nomor peraturannya belum tercatat/);
  assert.match(answer("siapa penanggung jawab D01.03.06", ctx).text, /Bupati/);
  assert.match(answer("apa tugas saya di menu ini", planning("Operator OPD")).steps.join(), /Rancangan Awal Renja PD/);
});

test("menu yang tidak dimiliki akun tetap dijelaskan tanpa tautan", () => {
  const ctx = planning("Operator OPD");
  const rpjmd = answer("apa itu rpjmd", ctx);
  assert.match(rpjmd.text, /Jangka Menengah Daerah[^]*tidak ada di menu akun Anda/);
  assert.ok(rpjmd.links.every((l) => ctx.menu.flatMap((s) => s.items).flatMap(itemPages).some((p) => p.href === l.href)));
  for (const q of ["cara unggah pokir", "unggah rkpdes"]) assert.match(answer(q, ctx).text, /tidak mengunggah/, q);
});

test("semua tombol saran di Perencanaan dan Data menghasilkan jawaban", () => {
  for (const role of roles) {
    for (const href of ["/dashboard", ...planning(role).menu.flatMap((s) => s.items).filter((i) => i.key === "dimensi-01").flatMap(itemPages).map((p) => p.href)]) {
      const ctx = planning(role, href);
      const guide = planningGuide(ctx);
      if (!guide) continue;
      const seen = new Set<string>();
      const queue = guide.suggestions.map((q) => ({ q, previous: undefined as ReturnType<typeof answer> | undefined }));
      for (const { q, previous } of queue) {
        const key = q + "|" + (previous?.planningStep ?? "");
        if (seen.has(key) || seen.size > 60) continue;
        seen.add(key);
        const result = answer(q, { ...ctx, previousGroup: previous?.planningGroup, previousStep: previous?.planningStep }, previous?.topic);
        assert.doesNotMatch(result.text, /belum mengenali|belum yakin|Sebutkan nama|tidak menemukan/, role + " · " + href + " · " + key);
        assert.equal(result.correction, undefined, q);
        queue.push(...result.suggestions.map((next) => ({ q: next, previous: result })));
      }
    }
  }
});

test("setiap menu dan submenu punya rekomendasi pertanyaan yang semuanya terjawab", () => {
  for (const role of roles) {
    const base = { ...planning(role), planning: false, instrumentStages: ["D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08", "D09"]
      .flatMap(instrumentStages) as HelpContext["instrumentStages"] };
    const items = base.menu.flatMap((s) => s.items);
    const check = (q: string, ctx: HelpContext, previous?: ReturnType<typeof answer>) => {
      const result = answer(q, { ...ctx, previousGroup: previous?.planningGroup, previousStep: previous?.planningStep,
        previousMenu: previous?.menu, previousPage: previous?.page }, previous?.topic);
      const label = role + " · " + ctx.href + " · " + q;
      assert.doesNotMatch(result.text, /belum mengenali|belum yakin|Sebutkan nama|tidak menemukan|yang mana\?/, label);
      assert.equal(result.correction, undefined, label);
      return result;
    };
    // Menu apa saja? → menu → submenu → pertanyaan.
    const start = check("Menu apa saja?", base);
    assert.deepEqual(start.suggestions, items.map((item) => "Menu " + item.label));
    for (const item of items) {
      const opened = check("Menu " + item.label, base, start);
      const pages = itemPages(item);
      if (pages.length > 1) assert.deepEqual(opened.suggestions, pages.map((page) => "Submenu " + page.label));
      for (const page of pages) {
        const card = pages.length > 1 ? check("Submenu " + page.label, base, opened) : opened;
        assert.deepEqual(card.links.map((l) => l.href), [page.href]);
        assert.ok(card.suggestions.length >= 3, role + " · " + page.label);
        for (const q of card.suggestions) check(q, base, card);
        const ctx = { ...base, href: page.href, menuKey: item.key, planning: item.key === "dimensi-01" };
        for (const q of menuGuide(ctx)!.suggestions) check(q, ctx);
      }
      const ctx = { ...base, menuKey: item.key, planning: item.key === "dimensi-01" };
      for (const q of menuGuide(ctx)!.suggestions) check(q, ctx);
    }
  }
});

test("rekomendasi halaman mengikuti hak ubah, menu yang dibahas dan salah ketik", () => {
  const admin = context("Admin KSKK");
  assert.match(answer("cara nambah data rup", admin).steps[1], /Uraian.*Nilai \/ Capaian/);
  assert.match(answer("fungsi jejk audit apa", admin).text, /pengguna, waktu/);
  assert.match(answer("siapa yng menyusun rka", { ...admin, instrumentStages: instrumentStages("D02") as HelpContext["instrumentStages"] }).text, /D02\.03\.03/);
  assert.equal(answer("Apa fungsi Tren KSKK?", { ...admin, menuKey: "scorecard" }).links[0].href, "/scorecard?section=tren");
  assert.equal(answer("Apa fungsi Tren KSKK?", { ...admin, menuKey: "evaluasi" }).links[0].href, "/evaluasi?tab=tren");
  assert.match(answer("Cara menambah data Manajemen Pengguna", admin).text, /hanya untuk dibaca/);
  const leader = menuGuide(context("Pimpinan Daerah", "/scorecard"))!;
  assert.ok(leader.suggestions.every((q) => !q.startsWith("Cara menambah")));
});

test("beberapa salah ketik, huruf tertukar dan spasi keliru tetap mengarah ke unggah Renstra PD", () => {
  const question = "bagiaimana car a uplot renstra pd";
  const clean = answer("Bagaimana cara mengunggah Renstra PD?", operator);
  assert.equal(clean.correction, undefined);
  assert.equal(clean.topic, "renstra");
  assert.equal(clean.links[0].href, flowHref("rpjmd-renstra"));
  assert.match(clean.steps.join(" "), /Renstra PD.*Unggah dokumen.*Pilih berkas/);
  for (const q of [question, "bagai mana caraupload renstrapd", "gmna cra uplod rensrta opd",
    "bagaimaana ca ra up load ren str a pd", "cara uplaod renstar pd", "cara uploadrenstrapd"]) {
    const result = answer(q, operator, "renja");
    assert.equal(result.topic, clean.topic, q);
    assert.deepEqual(result.links, clean.links, q);
    assert.deepEqual(result.steps, clean.steps, q);
  }
  const result = answer(question, operator);
  assert.equal(result.correction, "Bagaimana cara mengunggah Renstra PD?");
  assert.match(answer("klau wrod bsa?", operator, result.topic).text, /Renstra PD.*DOCX/);
  assert.match(answer("kenpa uplot renstra gagal?", operator).steps.join(" "), /tanggal pelantikan/);
});

test("salah ketik berat dan bahasa sehari-hari dibaca sebagai satu kalimat beserta tujuannya", () => {
  assert.equal(answer("bagiaimana car a uplot renstra pd", operator).purpose, "mengunggah Renstra PD");
  assert.equal(answer("sya mw masukin file renstra gmn ya", operator).topic, "renstra");
  assert.equal(answer("dimana men u kota kmasuk", operator).links[0].href, "/kotak-masuk");
  assert.match(answer("kenapa hagaal uplo addokumen", operator).purpose!, /unggahan yang gagal/);
  assert.equal(answer("gw mau setor laporan bulanan", operator).purpose, "mengirim Laporan KSKK PD");
  assert.match(answer("kenpa uplot renstra gagal?", operator).purpose!, /gagal untuk Renstra PD/);
  assert.equal(answer("cara hapus renstra", operator).topic, "revision");
});

test("asisten bertanya balik jika tujuan hanya berupa dugaan", () => {
  const unsure = answer("cara uplot kontrak", operator);
  assert.match(unsure.text, /belum yakin/);
  assert.equal(unsure.purpose, undefined);
  assert.equal(unsure.correction, undefined);
  assert.deepEqual(unsure.steps, []);
  assert.deepEqual(unsure.links, []);
  assert.ok(unsure.suggestions.length);
  for (const ctx of [operator, context("Admin KSKK")]) {
    const next = answer("cara uplot kontrak", ctx, "renstra");
    assert.doesNotMatch(next.text + next.purpose, /Renstra/);
    assert.deepEqual(next.steps, []);
  }
  assert.equal(answer("cara uplot kontrak", context("Admin KSKK"), "renstra").links[0].href, "/pengadaan?section=kontrak");
  for (const q of unsure.suggestions) assert.doesNotMatch(answer(q, operator).text, /belum (yakin|mengenali)/, q);
  for (const q of ["harga beras", "siapa presiden indonesia"]) assert.deepEqual(answer(q, operator).links.filter((l) => !l.href.startsWith("/sites/kskk/")), [], q);
});

test("koreksi memperhatikan istilah menu, tidak mengubah kode dan membedakan Renja dari Renstra", () => {
  assert.equal(answer("dmn mneu dokumn perencnaan", operator).links[0].href, planningDocumentsHref);
  assert.equal(answer("gmna cra uplod bkti dkung kegitan", operator).links[0].href, "/monitoring");
  assert.equal(answer("bagaimna cra uplod renj pd", operator, "renstra").topic, "renja");
  assert.equal(correctQuestion("bukt i D04.01.01", []), "bukti D04.01.01");
  assert.equal(correctQuestion("https://contoh.test/uplot/renstr", []), "https://contoh.test/uplot/renstr");
  const reviewer = answer("cara uplot renstar pd", context("Pemeriksa D01"));
  assert.match(reviewer.text, /memeriksa bukti Renstra/);
  assert.ok(reviewer.links.every((link) => !link.href.startsWith("/perencanaan")));
  assert.deepEqual(answer("cara uplot renstar pd", context("Pemeriksa D04")).links, []);
  for (const q of ["cara uplot ren pd", "uplot renja atau renstra"]) {
    const clarify = answer(q, operator, "renja");
    assert.deepEqual(clarify.steps, []);
    assert.deepEqual(clarify.links, []);
    assert.deepEqual(clarify.suggestions.map((q) => answer(q, operator).topic), ["renja", "renstra"]);
  }
});

test("setiap halaman dan tab menu akun dapat ditemukan lewat namanya", () => {
  for (const role of roles) {
    const active = context(role);
    for (const section of active.menu) {
      for (const page of section.items.flatMap(itemPages)) {
        const reply = answer("Di mana menu " + page.label + "?", active);
        assert.ok(reply.links.some((l) => l.href === page.href), role + " · " + page.label);
      }
    }
  }
});

test("unggah Renja mengikuti peran, termasuk pertanyaan lanjutan tentang format dan kegagalan", () => {
  const renja = answer("Gimana caranya mengupload dokumen Renja?", operator);
  assert.equal(renja.links[0].href, planningDocumentsHref);
  assert.match(renja.steps.join(" "), /Rancangan Awal.*SK Tim.*Pilih berkas/);
  const follow = answer("Kalau Word bisa?", operator, renja.topic);
  assert.match(follow.text, /PDF maksimal 10 MB/);
  assert.match(follow.text, /Simpan Sebagai/);
  assert.match(answer("File gagal diupload", operator, follow.topic).steps[0], /Renja/);
  assert.match(answer("Tidak bisa upload dokumen Renja", operator).text, /Periksa berkas/);
  assert.match(answer("berapa MB?", context("Operator OPD", planningDocumentsHref)).text, /Renja/);
  assert.match(answer("Bagaimana cara upload?", operator, "menu").steps.join(" "), /Unggah dokumen/);
});

test("asisten membedakan berkas kegiatan, laporan, instrumen dan dokumen tahapan", () => {
  const evidence = answer("cara uplod bukti dukung kegiatan", operator);
  assert.equal(evidence.links[0].href, "/monitoring");
  assert.match(evidence.steps.join(" "), /Detail.*Bukti Dukung.*XLSX/);
  const report = answer("Kirim laporan KSKK PD ke mana?", operator);
  assert.match(report.text, /Kepala PD mengirim/);
  assert.match(report.steps.join(" "), /Susun laporan.*Salinan digital laporan/);
  assert.equal(report.links[0].href, "/evaluasi?tab=laporan");
  const monev = answer("cara upload bukti dukung instrumen monev", operator);
  assert.match(monev.steps.join(" "), /Catat realisasi.*Simpan catatan/);
  assert.equal(answer("Cara upload bukti dukung LHP", operator).links[0].href, "/apip");
  assert.match(answer("Bagaimana pengupload dokumen?", operator).text, /10 MB/);
  assert.match(answer("Mengapa tahapan terkunci?", operator).text, /prasyarat/);
  assert.match(answer("Tugas saya hari ini apa?", operator).text, /3 tindakan/);
});

test("nama aplikasi, halaman terbuka dan kode langkah memperjelas tujuan unggah", () => {
  assert.match(answer("Menu apa saja yang bisa saya akses?", operator).text, /Ruang Kerja/);
  assert.equal(answer("Cara mengunggah dokumen di KSKK?", operator).topic, "upload");
  const here = answer("Cara upload di halaman ini?", context("Operator OPD", "/monitoring"), "renja");
  assert.match(here.steps.join(" "), /Detail.*Bukti Dukung/);
  const renja = answer("Cara upload D01.04.03", operator);
  assert.match(renja.text, /PDF/);
  assert.match(renja.steps.join(" "), /Pilih berkas/);
  assert.match(answer("Kalau Word bisa?", operator, renja.topic).text, /Simpan Sebagai/);
  const record = answer("Cara upload bukti D04.01.01", operator);
  assert.match(record.steps.join(" "), /Catat realisasi.*Simpan catatan/);
  assert.deepEqual(answer("Cara upload D04.01.01", context("Pemeriksa D04")).steps, []);
});

test("pemeriksa hanya mendapat panduan dan tautan untuk dimensi yang ditugaskan", () => {
  const reviewer = context("Pemeriksa D04");
  const response = answer("cara memeriksa unggahan PD", reviewer);
  assert.equal(response.links[0].href, uploadsHref);
  assert.match(response.steps.join(" "), /Unduh.*Verifikasi.*Kembalikan/);
  for (const q of ["Menu pengaturan", "Menu D05", "Bukti D03.02.01", "Di mana menu manajemen pengguna?"]) {
    assert.deepEqual(answer(q, reviewer).links, []);
  }
  const allowed = answer("bukti apa untuk D04.01.01?", reviewer);
  assert.match(allowed.text, /Lampiran standar terbaru/);
  assert.match(allowed.links[0].href, /^\/monev\/pelayanan-publik\//);
  const inactive = answer("D04.01.01", { ...reviewer, steps: [{ ...step, active: false }] });
  assert.deepEqual(inactive.links, []);
});

test("pertanyaan di luar panduan tidak menghasilkan tautan atau aksi dari teks pengguna", () => {
  for (const q of ["Bagaimana cuaca hari ini?", "Resep nasi goreng", "https://example.org/fake"]) {
    const result = answer(q, operator);
    assert.match(result.text, /belum mengenali/);
    assert.ok(result.links.every((link) => link.href.startsWith("/sites/kskk/")));
  }
});
