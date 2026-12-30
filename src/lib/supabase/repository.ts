import { reviewerFor } from "@/lib/kskk/reviewers";
import { getSupabase } from "./client";
import {
  defaultSettings,
  type Activity,
  type ApbdEntry,
  type AppState,
  type ApprovalDraft,
  type Evidence,
  type EvidenceTarget,
  type InstrumentRecord,
  type InstrumentScore,
  type InstrumentStage,
  type InstrumentStageEntry,
  type InstrumentStep,
  type KskkDecision,
  type KskkReport,
  type Organization,
  type Profile,
  type Stage,
  type StageDocument,
  type StageUnlock,
  type Village,
  type VillageProgress,
} from "./types";

const PAGE_SIZE = 500;
async function all<T>(table: string, order = "id", dimension?: string): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const query = getSupabase().from(table).select("*");
    if (dimension) query.like(table === "instrument_steps" ? "id" : "stepId", dimension + ".%");
    const { data, error } = await query.order(order).range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data as T[]));
    if (data.length < PAGE_SIZE) return rows;
  }
}
/** Biarkan menu lain tetap dapat digunakan selama migrasi tabel ini belum terpasang. */
const optional = <T>(table: string) =>
  all<T>(table).catch((error) => {
    if (error.code === "PGRST205" || error.code === "42P01") return null;
    throw error;
  });
/** RLS membatasi daftar profil lengkap ke Administrator. */
export const loadProfiles = () => all<Profile>("profiles");

export function errorMessage(error: unknown) {
  const e = error as { code?: string; message?: string };
  if (e.code === "42501")
    return "Akses ditolak. Akun Anda tidak memiliki hak untuk perubahan ini.";
  if (e.code === "40001")
    return "Data telah berubah atau akses ditolak. Muat ulang data dan coba lagi.";
  if (e.code === "23505") return "Kode atau data tersebut sudah digunakan.";
  if (e.code === "23503")
    return "Data terkait tidak ditemukan atau masih digunakan.";
  if (e.code === "23514" || e.code === "23502" || e.code?.startsWith("22"))
    return "Data tidak valid. Periksa nilai, tanggal, dan isian wajib.";
  return e.message || "Tidak dapat menghubungi Supabase. Silakan coba lagi.";
}
export async function loadProfile(id: string): Promise<Profile> {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  if (!data.active)
    throw new Error(
      "Akun belum aktif. Hubungi administrator untuk menetapkan role dan OPD.",
    );
  return data as Profile;
}
export function organizationScores(
  opd: Organization[],
  activities: Activity[],
): Organization[] {
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Makassar",
  });
  return opd.map((org) => {
    const rows = activities.filter((a) => a.opdId === org.id);
    const total = rows.reduce((sum, a) => sum + a.budget, 0);
    return {
      ...org,
      scores: [
        total
          ? rows.reduce((sum, a) => sum + a.budget * a.financial, 0) / total
          : 0,
        rows.length
          ? rows.reduce((sum, a) => sum + a.physical, 0) / rows.length
          : 0,
        rows.length
          ? (rows.filter((a) => a.deadline >= today || a.physical >= 100)
              .length /
              rows.length) *
            100
          : 0,
        rows.length
          ? (rows.filter((a) => a.evidence.length > 0).length / rows.length) *
            100
          : 0,
      ],
    };
  });
}
export async function loadState(role?: Profile["role"]): Promise<AppState> {
  const dimension = reviewerFor(role)?.code;
  const [
    activities,
    milestones,
    warnings,
    procurement,
    lhp,
    notifications,
    settings,
    opd,
    sections,
    evidence,
    reads,
    stages,
    stageDocuments,
    stageUnlocks,
    reports,
    decisions,
    villages,
    villageProgress,
    instrumentSteps,
    instrumentStages,
    instrumentStageEntries,
    instrumentRecords,
    instrumentScores,
    apbdEntries,
    approvalDrafts,
  ] = await Promise.all([
    all<Activity>("activities"),
    all<AppState["milestones"][number]>("milestones"),
    all<AppState["warnings"][number]>("warnings"),
    all<AppState["procurement"][number]>("procurement"),
    all<AppState["lhp"][number]>("lhp"),
    all<AppState["notifications"][number]>("notifications"),
    all<AppState["settings"]>("settings"),
    all<Organization>("opd"),
    all<AppState["sections"][number]>("section_rows"),
    all<Evidence>("evidence"),
    all<{ notification_id: string }>("notification_reads", "notification_id"),
    all<Stage>("stages", "sort"),
    all<StageDocument>("stage_documents"),
    all<StageUnlock>("stage_unlocks"),
    all<KskkReport>("kskk_reports"),
    all<KskkDecision>("kskk_decisions"),
    all<Village>("villages"),
    all<VillageProgress>("village_progress"),
    all<InstrumentStep>("instrument_steps", "id", dimension),
    all<InstrumentStage>("instrument_stages", "id", dimension),
    all<InstrumentStageEntry>("instrument_stage_entries", "id", dimension),
    all<InstrumentRecord>("instrument_records", "id", dimension),
    all<InstrumentScore>("instrument_scores", "id", dimension),
    optional<ApbdEntry>("apbd_entries"),
    optional<ApprovalDraft>("approval_drafts"),
  ]);
  if (!settings[0])
    throw new Error(
      "Pengaturan basis data belum tersedia. Jalankan migrasi Supabase.",
    );
  const files = (key: keyof Evidence, id: string) =>
    evidence.filter((e) => e[key] === id);
  const withEvidence = activities.map((a) => ({
    ...a,
    evidence: files("activityId", a.id),
  }));
  return {
    activities: withEvidence,
    milestones,
    warnings,
    procurement,
    lhp: lhp.map((l) => ({ ...l, evidence: files("lhpId", l.id) })),
    notifications: notifications
      .map((n) => ({
        ...n,
        read: reads.some((r) => r.notification_id === n.id),
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    settings: { ...defaultSettings, ...settings[0] },
    opd: organizationScores(
      opd,
      withEvidence.filter((a) => a.year === settings[0].year),
    ),
    sections,
    stages,
    stageDocuments: stageDocuments.map((d) => ({
      ...d,
      evidence: files("documentId", d.id),
    })),
    stageUnlocks,
    reports: reports.map((r) => ({ ...r, evidence: files("reportId", r.id) })),
    decisions: decisions.map((d) => ({
      ...d,
      evidence: files("decisionId", d.id),
    })),
    villages: villages.sort(
      (a, b) =>
        a.district.localeCompare(b.district) || a.name.localeCompare(b.name),
    ),
    villageProgress: villageProgress.map((p) => ({
      ...p,
      evidence: files("villageProgressId", p.id),
    })),
    instrumentSteps,
    // Hanya dibaca: belum ada di stateChanges, sehingga tidak pernah ikut disimpan.
    instrumentStages,
    instrumentStageEntries,
    instrumentRecords: instrumentRecords.map((r) => ({
      ...r,
      evidence: files("instrumentRecordId", r.id),
    })),
    instrumentScores,
    apbdAvailable: apbdEntries !== null,
    apbdEntries: (apbdEntries ?? []).map((entry) => ({
      ...entry,
      evidence: files("apbdEntryId", entry.id),
    })),
    draftsAvailable: approvalDrafts !== null,
    approvalDrafts: (approvalDrafts ?? []).map((draft) => ({
      ...draft,
      evidence: files("approvalDraftId", draft.id),
    })),
  };
}
/** Evaluasi EWS harian (sekali per hari WITA); Administrator dapat memaksa ulang. */
export async function runDailyEws(force = false) {
  const { data, error } = await getSupabase().rpc("kskk_run_ews", { force });
  if (error) throw error;
  return Number(data ?? 0);
}
type RecordData = { id: string; version?: number; [key: string]: unknown };
type Change = {
  table: string;
  id: string;
  operation?: string;
  version?: number;
  record?: Record<string, unknown>;
};
/** Kolom yang disimpan. Daftar berkas (`evidence` berupa larik) punya tabelnya sendiri; pada master
 * instrumen `evidence` adalah teks bukti dan ikut disimpan. */
function writable(row: RecordData) {
  return Object.fromEntries(
    Object.entries(row).filter(
      ([key, value]) =>
        !["version", "created_at", "updated_at"].includes(key) &&
        !(key === "evidence" && Array.isArray(value)),
    ),
  );
}
export function stateChanges(before: AppState, after: AppState): Change[] {
  const changes: Change[] = [];
  for (const [key, table] of [
    ["activities", "activities"],
    ["milestones", "milestones"],
    ["warnings", "warnings"],
    ["procurement", "procurement"],
    ["lhp", "lhp"],
    ["sections", "section_rows"],
    ["settings", "settings"],
    ["stages", "stages"],
    ["stageDocuments", "stage_documents"],
    ["stageUnlocks", "stage_unlocks"],
    ["reports", "kskk_reports"],
    ["decisions", "kskk_decisions"],
    ["villages", "villages"],
    ["villageProgress", "village_progress"],
    ["instrumentSteps", "instrument_steps"],
    ["instrumentRecords", "instrument_records"],
    ["instrumentScores", "instrument_scores"],
    ["instrumentStageEntries", "instrument_stage_entries"],
    ["apbdEntries", "apbd_entries"],
    ["approvalDrafts", "approval_drafts"],
  ] as const) {
    const previous = (
      key === "settings" ? [{ ...before.settings, id: "global" }] : before[key]
    ) as RecordData[];
    const next = (
      key === "settings" ? [{ ...after.settings, id: "global" }] : after[key]
    ) as RecordData[];
    const old = new Map(previous.map((r) => [r.id, r]));
    for (const row of next) {
      const existing = old.get(row.id);
      const record = writable(row);
      if (
        !existing ||
        JSON.stringify(writable(existing)) !== JSON.stringify(record)
      )
        changes.push({
          table,
          id: row.id,
          operation: existing ? "update" : "insert",
          version: existing?.version,
          record,
        });
      old.delete(row.id);
    }
    for (const row of old.values())
      changes.push({
        table,
        id: row.id,
        operation: "delete",
        version: row.version,
      });
  }
  for (const n of after.notifications) {
    if (n.read && !before.notifications.find((old) => old.id === n.id)?.read)
      changes.push({ table: "notification_reads", id: n.id });
  }
  return changes;
}
export async function persistState(before: AppState, after: AppState) {
  const changes = stateChanges(before, after);
  if (!changes.length) return;
  const { error } = await getSupabase().rpc("kskk_apply_changes", { changes });
  if (error) throw error;
}
/** Jenis berkas yang diterima bucket kskk-evidence. */
export const allowedTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];
const evidenceFolders: Record<string, string> = {
  activityId: "activities",
  lhpId: "lhp",
  documentId: "documents",
  reportId: "reports",
  decisionId: "decisions",
  villageProgressId: "villages",
  instrumentRecordId: "instruments",
  apbdEntryId: "apbd",
  approvalDraftId: "approvals",
};
export function evidencePath(target: EvidenceTarget, id: string) {
  const [key, parent] = Object.entries(target)[0] as [string, string];
  // Matches the evidence_path constraint: only LHP numbers contain slashes.
  const folder = key === "lhpId" ? parent.replaceAll("/", "_") : parent;
  return `${evidenceFolders[key]}/${folder}/${id}`;
}
export async function uploadEvidence(file: File, target: EvidenceTarget) {
  if (
    !allowedTypes.includes(file.type) ||
    file.size === 0 ||
    file.size > 10 * 1024 * 1024
  )
    throw new Error(
      "Gunakan PDF, JPG, PNG, DOCX, atau XLSX dengan ukuran 1 byte–10 MB.",
    );
  const id = crypto.randomUUID();
  const path = evidencePath(target, id);
  const db = getSupabase();
  const { error: metadataError } = await db
    .from("evidence")
    .insert({
      id,
      ...target,
      path,
      name: file.name,
      size: file.size,
      mime: file.type,
    });
  if (metadataError) throw metadataError;
  const { error } = await db.storage
    .from("kskk-evidence")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    const { error: cleanupError } = await db
      .from("evidence")
      .delete()
      .eq("id", id);
    if (cleanupError)
      throw new Error(
        "Berkas gagal diunggah, tetapi namanya sudah tercatat. Muat ulang halaman, hapus berkas tersebut, lalu unggah lagi.",
      );
    throw error;
  }
}
export async function removeEvidence(evidence: Evidence) {
  const db = getSupabase();
  const { error } = await db.storage
    .from("kskk-evidence")
    .remove([evidence.path]);
  if (error) throw error;
  const { data, error: metadataError } = await db
    .from("evidence")
    .delete()
    .eq("id", evidence.id)
    .select("id")
    .single();
  if (metadataError || !data)
    throw metadataError || new Error("Metadata evidence tidak dapat dihapus.");
}
/**
 * Membuka berkas di tab baru (PDF tampil di peramban). Tab dibuka saat diklik agar tidak diblokir
 * peramban, lalu diarahkan ke tautan bertanda tangan yang berlaku 60 detik.
 */
export async function openEvidence(evidence: Evidence) {
  const tab = window.open("", "_blank");
  try {
    const { data, error } = await getSupabase()
      .storage.from("kskk-evidence")
      .createSignedUrl(evidence.path, 60);
    if (error) throw error;
    if (!tab) return void window.location.assign(data.signedUrl);
    tab.opener = null;
    tab.location.href = data.signedUrl;
  } catch (e) {
    tab?.close();
    throw e;
  }
}
export async function downloadEvidence(evidence: Evidence) {
  const { data, error } = await getSupabase()
    .storage.from("kskk-evidence")
    .createSignedUrl(evidence.path, 60, { download: evidence.name });
  if (error) throw error;
  const link = document.createElement("a");
  link.href = data.signedUrl;
  link.rel = "noopener";
  link.click();
}
