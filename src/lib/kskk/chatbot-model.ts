// Klasifikasi pertanyaan di peramban. Beberapa contoh pendek per topik membuat
// istilah seperti “bukti”, “unggah” dan “laporan” bisa dipelajari dalam konteks.
const examples = {
  welcome: ["halo", "hai", "selamat pagi", "assalamualaikum", "bantuan", "bantu", "kamu bisa apa", "terima kasih", "terimakasih"],
  about: ["apa itu kskk", "kepanjangan kskk", "fungsi aplikasi kskk", "kskk command center"],
  menu: ["menu", "daftar menu", "mencari menu", "navigasi", "menu yang tersedia", "menu saya"],
  role: ["peran saya", "tugas saya", "hak akses saya", "apa tanggung jawab saya", "kenapa menu tidak muncul"],
  duties: ["kepala pd dan operator", "tugas operator", "tugas kepala pd", "beda operator kepala"],
  inbox: ["kotak masuk", "pekerjaan hari ini", "tugas hari ini", "tindakan menunggu", "dokumen menunggu persetujuan", "kerjakan"],
  calendar: ["kalender", "jadwal", "cek tenggat", "batas waktu", "tanggal jatuh tempo", "tenggat dokumen"],
  guide: ["alur kerja", "pedoman teknis", "panduan kskk", "buku petunjuk", "unduh pedoman pdf"],
  dashboard: ["dasbor", "ringkasan kinerja", "halaman utama"],
  data: ["input data", "tambah data", "isi data", "perbarui data", "ubah data"],
  upload: ["unggah", "unggah dokumen", "unggah berkas", "unggah pdf", "tambah lampiran", "kirim berkas", "melampirkan berkas", "input dokumen"],
  formats: ["format", "ukuran", "maksimal berapa mb", "batas ukuran berkas", "jenis berkas", "format berkas unggah",
    "berkas yang didukung", "boleh word", "pdf", "wajib pdf", "bisa excel", "foto jpg png", "docx xlsx", "berapa mb", "foto"],
  failure: ["gagal", "gagal unggah", "tidak bisa unggah", "berkas ditolak", "berkas terlalu besar",
    "unggah error", "tombol unggah tidak muncul", "tidak bisa pilih berkas", "berkas kosong"],
  revision: ["revisi", "dokumen dikembalikan", "perbaiki dokumen", "ganti berkas", "salah unggah", "hapus berkas", "unggah ulang"],
  download: ["unduh berkas", "buka lampiran", "melihat bukti", "unduh bukti", "lihat berkas yang sudah diunggah"],
  submit: ["setelah unggah", "lalu bagaimana", "langkah selanjutnya", "ajukan dokumen", "kirim draf", "setelah itu", "sudah unggah dokumen"],
  locked: ["terkunci", "tahapan terkunci", "dokumen terkunci", "tahap belum terbuka", "prasyarat"],
  renstra: ["renstra", "renstra pd", "unggah renstra", "unggah dokumen renstra", "rencana strategis perangkat daerah"],
  renja: ["renja", "unggah renja", "unggah dokumen renja", "dokumen perencanaan", "rancangan awal", "rancangan akhir",
    "sk tim", "sop penyusunan renja", "se bupati", "rencana kerja perangkat daerah", "alur renja"],
  evidence: ["bukti dukung", "unggah bukti", "unggah bukti dukung kegiatan", "unggah foto kegiatan", "unggah bukti kegiatan", "lampiran kegiatan"],
  monev: ["monev", "instrumen", "instrumen monev", "dimensi", "tahapan langkah", "lihat tahapan",
    "catat realisasi", "unggah bukti monev", "unggah bukti instrumen", "simpan catatan", "catatan realisasi"],
  report: ["laporan kskk pd", "kirim laporan", "laporan bulanan", "susun laporan", "unggah laporan", "unggah laporan pd", "draf laporan"],
  uploads: ["unggahan pd", "cek unggahan", "belum mengunggah", "lihat unggahan pd", "berkas dari pd"],
  review: ["verifikasi", "verifikasi bukti", "periksa dokumen", "kembalikan catatan", "setujui dokumen", "pemeriksaan", "verifikasi catatan"],
  scores: ["penilaian", "nilai dimensi", "beri nilai", "menilai", "rekap instrumen", "skor kecepatan ketepatan", "simpan penilaian", "rekap nilai", "memberi nilai"],
  progress: ["progres", "pemantauan kegiatan", "perbarui progres", "isi realisasi fisik", "realisasi keuangan", "progres kegiatan"],
  rok: ["rok", "tambah kegiatan", "buat rok", "tonggak capaian", "rencana operasional kegiatan"],
  warning: ["peringatan dini", "ews", "peringatan", "terlambat", "tindakan korektif", "tutup peringatan"],
  audit: ["lhp", "apip", "unggah bukti lhp", "temuan", "tindak lanjut lhp"],
  village: ["musdes", "apbdes", "rkpdes", "laporan desa", "unggah bukti desa"],
  procurement: ["pengadaan", "pbj", "tambah paket", "paket pengadaan"],
  export: ["ekspor", "unduh laporan", "cetak laporan", "csv", "ekspor data", "ekspor laporan", "daftar laporan"],
  profile: ["profil", "ubah nama", "ganti akun", "keluar akun", "menu profil"],
  login: ["login", "login cepat", "masuk akun", "masuk aplikasi", "akun demo"],
  password: ["password", "ganti kata sandi", "lupa kata sandi", "reset password"],
  filter: ["filter pd", "pilih opd", "ganti perangkat daerah", "semua pd"],
  approval: ["draf persetujuan", "draf persetujuan dokumen", "buat draf persetujuan", "buat draf", "draf dokumen", "draf dikembalikan", "tinjau draf", "draf surat",
    "minta persetujuan", "ajukan persetujuan", "persetujuan bupati", "persetujuan sekda", "pejabat menyetujui draf", "persetujuan dokumen", "menyetujui draf"],
  stages: ["tahapan kegiatan", "siklus apbd", "titik pantau", "isi subkegiatan", "subkegiatan", "kirim bukti subkegiatan"],
  chart: ["grafik dokumen pd", "grafik pengiriman", "pengiriman data pd", "dokumen terkirim per pd", "diagram batang"],
  theme: ["mode malam", "mode gelap", "mode terang", "tampilan gelap", "ganti tema", "dark mode", "layar terlalu terang"],
  notice: ["notifikasi", "pusat notifikasi", "pemberitahuan", "ikon lonceng", "tandai notifikasi dibaca"],
  present: ["mode presentasi", "presentasi", "tampilan rapat"],
  search: ["pencarian global", "kotak pencarian", "pencarian data"],
  refresh: ["muat ulang", "muat ulang data", "data belum berubah", "data tidak muncul", "segarkan halaman"],
};

export type Topic = keyof typeof examples;

const stopWords = new Set(
  "apa apakah aja saja itu ini di ke dari yang untuk dengan pada dan atau saya aku kita anda sih ya dong kak min tolong mau ingin gimana bagaimana cara bisa dimana mana ada cari mencari lihat melihat jelaskan tentang fungsi buka pakai gunakan menggunakan tersebut kalau jika boleh kah kok kenapa mengapa berapa perlu harus yg nya hari gw gue udah ajarin ajari".split(" "),
);
const synonyms: Record<string, string> = {
  approve: "setujui", menyetujui: "setujui", disetujui: "setujui", notif: "notifikasi", tema: "mode", gelap: "malam",
  upload: "unggah", pengupload: "unggah", mengupload: "unggah", diupload: "unggah",
  pengunggahan: "unggah", penguploadan: "unggah", mengunggah: "unggah", diunggah: "unggah", ngupload: "unggah",
  file: "berkas", files: "berkas", download: "unduh", mengunduh: "unduh", lampiran: "berkas",
  deadline: "tenggat", opd: "pd", dashboard: "dasbor", inbox: "masuk", evidence: "bukti",
  enggak: "tidak", gak: "tidak", ga: "tidak", nggak: "tidak", tdk: "tidak",
  memulai: "mulai", mengisi: "isi", mengirim: "kirim", mengirimkan: "kirim", mengajukan: "ajukan", mengubah: "ubah", mengganti: "ganti", update: "perbarui",
  memperbarui: "perbarui", menambah: "tambah", menambahkan: "tambah", membuat: "buat",
  memverifikasi: "verifikasi", memeriksa: "periksa", pemeriksa: "periksa", memantau: "pemantauan", monitoring: "pemantauan",
  masukin: "unggah", masukkan: "unggah", memasukkan: "unggah", naro: "unggah", taruh: "unggah", menaruh: "unggah", uploadkan: "unggah",
  setor: "kirim", menyetor: "kirim", ngirim: "kirim", ngisi: "isi", ngecek: "periksa", mengecek: "periksa", dokumennya: "dokumen",
  lapor: "laporan", melapor: "laporan", melaporkan: "laporan",
  merevisi: "revisi", menghapus: "hapus", memperbaiki: "perbaiki", betulin: "perbaiki", benerin: "perbaiki", pasword: "password", sandinya: "sandi",
  progress: "progres", draft: "draf", submenu: "menu", maks: "maksimal", max: "maksimal", export: "ekspor",
};

// Ejaan pendek juga menjadi calon koreksi, misalnya “uplot” dekat dengan “uplod”.
const spelling = new Map(Object.entries({
  uplod: "upload", uploud: "upload", uplaod: "upload",
  gmn: "gimana", gmna: "gimana", bgmn: "bagaimana", cra: "cara", dmn: "dimana",
  yng: "yang", yag: "yang", sya: "saya", sy: "saya", mw: "mau", gmana: "gimana", dmna: "dimana", bs: "bisa", dok: "dokumen", krm: "kirim",
  knp: "kenapa", brp: "berapa", bsa: "bisa", pake: "pakai", klu: "kalau",
}));
const vocabulary = new Set([
  ...stopWords, ...Object.keys(synonyms), ...Object.values(synonyms), ...spelling.keys(),
  ...Object.values(examples).flat().join(" ").split(" "),
  "perangkat", "daerah", "halaman", "lampirkan", "dapat", "letak", "sini", "diakses", "fitur", "disini",
  "kapan", "mulai", "urutan", "persyaratan", "perbedaan", "sektoral", "pokir", "rpjmd", "rkpd", "ren", "rens",
  // Kata umum yang benar ejaannya, agar tidak diubah menjadi istilah KSKK yang mirip.
  ..."siapa kecamatan kelurahan sekolah dinas kantor harga beras malam siang orang baru lama besar kecil banyak jumlah lebih kurang sama lain semua setiap bupati sekretaris badan anggaran surat nomor nama judul isian kolom tabel layar aplikasi ponsel laptop internet sinyal jaringan aman resmi bulan tahun minggu kondisi keadaan januari februari maret april mei juni juli agustus september oktober november desember".split(" "),
  ...`masih paling periode sampai sedang akan telah pernah selalu sering jarang hanya juga lagi lalu kemudian sebelum sesudah antara selama sejak hingga agar supaya
  karena sebab jadi maka tetapi tapi namun bahwa adalah ialah yaitu seperti sebagai oleh kepada terhadap dalam luar atas bawah depan belakang samping kiri
  kanan tengah awal akhir pertama kedua ketiga terakhir satu dua tiga empat lima enam tujuh delapan sembilan sepuluh mereka kami kamu beliau orangnya siapa
  saja para beberapa sebagian seluruh total rata selisih tinggi rendah cepat lambat tepat benar salah penting mudah sulit jelas lengkap kurang cukup sangat terlalu
  kirim terima balas jawab tanya bertanya tahu paham mengerti butuh pilih tekan klik ketik simpan batal selesai berhenti lanjut lanjutkan kembali pindah naik turun
  masuk keluar muncul hilang rusak macet melengkapi lengkapi dilengkapi lambat minta diminta kasih beri diberi diberikan dibuat diisi diperiksa ditetapkan diverifikasi diterima ditolak dikirim terkirim tertahan tertinggal
  mendekati melewati lewat jatuh sisa bagian pihak pejabat kepala pegawai atasan bawahan tim anggota warga masyarakat rakyat wilayah kabupaten provinsi pusat pagi sore kemarin
  besok lusa nanti tadi barusan minggu mingguan bulanan tahunan harian triwulan semester jam menit detik waktu cuaca resep nasi makan minum film lagu musik
  berita olahraga bola harga beli jual uang gaji`.split(/\s+/),
]);

// Jarak edit dengan pertukaran dua huruf bersebelahan dihitung sebagai satu kesalahan.
function editDistance(a: string, b: string) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    const prev = rows[i - 1];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1);
    }
    rows.push(row);
  }
  return rows[a.length][b.length];
}

type Reading = { text: string; fixed: string[]; unknown: string[] };
type Option = { cost: number; output: string };
type Dictionary = {
  labels: string;
  words: Set<string>;
  entries: { word: string; letters: number; sorted: string; limit: number }[];
  seen: Map<string, Option | undefined>;
};

const sortLetters = (word: string) => [...word].sort().join("");
function letterSet(word: string) {
  let bits = 0;
  for (let i = 0; i < word.length; i++) bits |= 1 << (word.charCodeAt(i) - 97);
  return bits;
}
function countBits(bits: number) {
  let count = 0;
  for (; bits; bits &= bits - 1) count++;
  return count;
}

// Kosakata mengikuti menu akun dan dipakai ulang selama menunya sama.
let dictionary: Dictionary | undefined;
function dictionaryFor(labels: string[]) {
  const key = labels.join(" ").toLowerCase();
  if (dictionary?.labels === key) return dictionary;
  const words = new Set([...vocabulary, ...(key.match(/[a-z]+/g) ?? [])]);
  // “reset” terlalu dekat dengan “resep”. “ren” dan “rens” perlu ditanyakan, bukan dijadikan hasil koreksi.
  const entries = [...words].filter((word) => /^[a-z]{3,}$/.test(word) && !["reset", "ren", "rens"].includes(word)).map((word) => ({
    word, letters: letterSet(word), sorted: sortLetters(word),
    // Semakin panjang kata, semakin banyak kesalahan yang masih bisa dikenali.
    limit: word.length < 6 ? 1 : word.length < 10 ? 2 : 3,
  }));
  return dictionary = { labels: key, words, entries, seen: new Map() };
}

function closestWord(segment: string, { words, entries, seen }: Dictionary): Option | undefined {
  if (words.has(segment)) return { cost: 0, output: spelling.get(segment) ?? segment };
  if (segment.length < 3) return;
  if (seen.has(segment)) return seen.get(segment);
  const letters = letterSet(segment);
  const sorted = sortLetters(segment);
  let best: Option | undefined;
  let tied = false;
  for (const entry of entries) {
    const { word, limit } = entry;
    if (Math.abs(word.length - segment.length) > limit) continue;
    if (countBits(entry.letters & ~letters) > limit || countBits(letters & ~entry.letters) > limit) continue;
    if ((word.length === 3 || segment.length === 3) && entry.sorted !== sorted) continue;
    const distance = editDistance(segment, word);
    if (distance > limit) continue;
    const cost = distance + (word[0] === segment[0] ? 0 : 0.3);
    const output = spelling.get(word) ?? word;
    if (!best || cost < best.cost) {
      best = { cost, output };
      tied = false;
    } else if (cost === best.cost && output !== best.output) tied = true;
  }
  // Jika dua kata sama dekat, biarkan kata asli untuk tahap pengenalan tujuan.
  const result = tied ? undefined : best;
  if (seen.size > 5000) seen.clear();
  seen.set(segment, result);
  return result;
}

const spaceCost = 0.6;
const unknownCost = 2.6;

// Cari susunan kata dengan kesalahan paling sedikit untuk seluruh potongan kalimat.
// Spasi yang hilang dan spasi berlebih ditimbang bersama salah ketik hurufnya.
function readWords(words: string[], dictionary: Dictionary): Reading {
  const lower = words.map((word) => word.toLowerCase());
  const text = lower.join("");
  const starts = new Map<number, number>();
  let offset = 0;
  lower.forEach((word, i) => {
    starts.set(offset, i);
    offset += word.length;
  });
  starts.set(offset, words.length);
  type Path = Reading & { cost: number; parts: string[] };
  const paths: (Path | undefined)[] = [{ cost: 0, parts: [], text: "", fixed: [], unknown: [] }];
  const extend = (from: Path, to: number, cost: number, part: string, kind?: "fixed" | "unknown") => {
    if (paths[to] && paths[to].cost <= from.cost + cost) return;
    paths[to] = {
      cost: from.cost + cost, text: "", parts: [...from.parts, part],
      fixed: kind === "fixed" ? [...from.fixed, part] : from.fixed,
      unknown: kind === "unknown" ? [...from.unknown, part] : from.unknown,
    };
  };
  for (let i = 0; i < text.length; i++) {
    const from = paths[i];
    if (!from) continue;
    const token = starts.get(i);
    if (token !== undefined) {
      const word = lower[token];
      const known = word.endsWith("nya") && dictionary.words.has(word.slice(0, -3));
      extend(from, i + word.length, known ? 0 : unknownCost, words[token], known ? undefined : "unknown");
    }
    let spaces = 0;
    for (let j = i + 1; j <= Math.min(text.length, i + 18); j++) {
      if (j > i + 1 && starts.has(j - 1)) spaces++;
      const match = closestWord(text.slice(i, j), dictionary);
      // Beberapa kata yang benar tidak digabung menjadi istilah yang hanya agak mirip, misalnya “resep nasi” menjadi “presentasi”.
      if (!match || (spaces && match.cost >= 3)) continue;
      const whole = token !== undefined && starts.get(j) === token + 1;
      const cost = match.cost + spaces * spaceCost + (starts.has(j) ? 0 : spaceCost);
      const same = whole && match.output === lower[token];
      extend(from, j, cost, same ? words[token] : match.output, match.cost ? "fixed" : undefined);
    }
  }
  const best = paths[text.length]!;
  return { text: best.parts.join(" "), fixed: best.fixed, unknown: best.unknown };
}

export function readQuestion(input: string, labels: string[]): Reading {
  const dictionary = dictionaryFor(labels);
  const fixed: string[] = [];
  const unknown: string[] = [];
  // Pertahankan alamat, angka, kode langkah, dan tanda baca.
  const text = input.replace(/https?:\/\/\S+|\S+@\S+|[a-z0-9]+(?:\s+[a-z0-9]+)*/gi, (chunk) => {
    if (chunk.includes("@") || chunk.includes("://")) return chunk;
    const words = chunk.split(/\s+/);
    const known = words.map((word) => dictionary.words.has(word.toLowerCase()));
    const opaque = words.map((word) => /\d/.test(word) || word.length > 30);
    const result: string[] = [];
    for (let i = 0; i < words.length;) {
      // Sertakan satu kata di kedua sisi karena spasi bisa jatuh di dalam kata tetangga.
      const suspicious = (k: number) => k < words.length && !known[k] && !opaque[k];
      if (opaque[i] || (!suspicious(i) && !suspicious(i + 1))) {
        result.push(spelling.get(words[i].toLowerCase()) ?? words[i]);
        i++;
        continue;
      }
      let end = i + 1;
      while (end < words.length && end - i < 10 && !opaque[end] && (suspicious(end) || suspicious(end - 1) || suspicious(end + 1))) end++;
      const reading = readWords(words.slice(i, end), dictionary);
      result.push(reading.text);
      fixed.push(...reading.fixed);
      unknown.push(...reading.unknown);
      i = end;
    }
    const joined = result.join(" ");
    return joined === words.join(" ") ? chunk : joined;
  });
  return { text, fixed, unknown };
}

export function correctQuestion(input: string, labels: string[]) {
  return readQuestion(input, labels).text;
}

// Kata di luar contoh pertanyaan, misalnya nama dokumen yang belum ada panduannya.
export const isUnfamiliar = (word: string) => !vocabulary.has(word) && !/\d/.test(word);

export function terms(text: string): string[] {
  return text.toLowerCase().replace(/\bperangkat daerah\b/g, "pd")
    .split(/[^a-z0-9]+/).map((s) => s.length > 5 ? s.replace(/nya$/, "") : s)
    .filter((s) => s && !stopWords.has(s))
    .map((s) => Object.hasOwn(synonyms, s) ? synonyms[s] : s);
}

// K-nearest neighbors dengan jarak kosinus. IDF dihitung dari contoh lokal.
// Trigram huruf membantu mengenali salah ketik tanpa mengaburkan singkatan pendek.
function features(words: string[]) {
  const result = new Map<string, number>();
  for (const word of words) {
    result.set(word, 1);
    if (word.length < 4) continue;
    const padded = '^' + word + '$';
    for (let i = 0; i < word.length; i++) {
      result.set('#' + padded.slice(i, i + 3), 1 / Math.sqrt(word.length));
    }
  }
  return result;
}

function train() {
  const samples = (Object.keys(examples) as Topic[]).flatMap((topic) =>
    examples[topic].map((example) => ({ topic, vector: features(terms(example)) })),
  );
  const counts = new Map<string, number>();
  for (const { vector } of samples)
    for (const key of vector.keys()) counts.set(key, (counts.get(key) ?? 0) + 1);

  function normalize(vector: Map<string, number>) {
    let squared = 0;
    for (const [key, tf] of vector) {
      const weight = tf * (1 + Math.log((samples.length + 1) / (1 + (counts.get(key) ?? 0))));
      vector.set(key, weight);
      squared += weight * weight;
    }
    const length = Math.sqrt(squared);
    for (const [key, weight] of vector) vector.set(key, weight / length);
    return vector;
  }

  for (const sample of samples) normalize(sample.vector);
  const compare = (words: string[]) => {
    const query = normalize(features(words));
    return samples.map(({ topic, vector }) => {
      let similarity = 0;
      for (const [key, weight] of vector) similarity += weight * (query.get(key) ?? 0);
      return { topic, similarity };
    }).sort((a, b) => b.similarity - a.similarity);
  };
  // Topik terdekat untuk ditawarkan saat tujuan belum cukup jelas.
  const nearest = (words: string[]) => words.some((word) => counts.has(word))
    ? [...new Set(compare(words).filter((n) => n.similarity >= 0.24).map((n) => n.topic))].slice(0, 3) : [];
  const classify = (words: string[]): Topic | undefined => {
    if (words.length >= 3 && words.filter((word) => counts.has(word)).length < words.length / 2) return;
    const neighbors = compare(words);
    const best = neighbors[0].similarity;
    if (best < 0.32) return;
    const votes = new Map<Topic, number>();
    for (const { topic, similarity } of neighbors.slice(0, 3)) {
      if (similarity >= best * 0.75) votes.set(topic, (votes.get(topic) ?? 0) + similarity ** 3);
    }
    return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  return { classify, nearest };
}

let model: ReturnType<typeof train> | undefined;
export function classify(words: string[]) {
  model ??= train();
  return model.classify(words);
}

export function nearestTopics(words: string[]) {
  model ??= train();
  return model.nearest(words);
}
