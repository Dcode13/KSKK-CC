"use client";
import { usePdFilter } from "./pd-filter";
// Form tambah dan ubah paket pengadaan, temuan LHP, dan tonggak capaian. Batas aksesnya ditegakkan database:
// paket dan tonggak mengikuti hak ubah kegiatannya, temuan hanya dibuat Inspektorat atau Administrator.
import { useState, type FormEvent, type ReactNode } from "react";
import { money, useOrganizations, useStore, type Activity } from "./store";
import { Field, Modal } from "./shared";
import { findingDeadline, findingRules } from "@/lib/kskk/findings";
import { crossOpd, todayWita } from "@/lib/kskk/workflow";
import type { AppState, Profile } from "@/lib/supabase/types";

type Package = AppState["procurement"][number];
type Finding = AppState["lhp"][number];
type Milestone = AppState["milestones"][number];

export const packageStages = [
  "RUP",
  "KAK",
  "HPS",
  "Tender",
  "Kontrak",
  "Mobilisasi",
  "Pelaksanaan",
  "Serah Terima",
];
/** Metode pemilihan penyedia menurut Perpres 16/2018 dan perubahannya. */
const methods = [
  "Tender",
  "Tender Cepat",
  "Seleksi",
  "E-Purchasing",
  "Pengadaan Langsung",
  "Penunjukan Langsung",
];
/** Kegiatan yang dapat diberi paket oleh akun ini. */
export const ownActivities = (state: AppState, profile: Profile | null) =>
  state.activities.filter((a) => crossOpd(profile) || a.opdId === profile?.opdId);

function Form({
  title,
  submit,
  onSave,
  onClose,
  children,
}: {
  title: string;
  submit: string;
  /** Mengembalikan benar bila tersimpan; dialog lalu ditutup. */
  onSave: (value: (name: string) => string) => Promise<boolean>;
  onClose: () => void;
  children: ReactNode;
}) {
  const { saving } = useStore();
  return (
    <Modal title={title} onClose={onClose} wide>
      <form
        onSubmit={async (e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (await onSave((name) => String(f.get(name) ?? "").trim())) onClose();
        }}
      >
        {children}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button className="btn primary" disabled={saving}>
            {submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
const upsert = <T extends { id: string }>(rows: T[], row: T) =>
  rows.some((r) => r.id === row.id) ? rows.map((r) => (r.id === row.id ? row : r)) : [...rows, row];

export function PackageForm({ item, onClose }: { item?: Package; onClose: () => void }) {
  const { state, session, setState, notify } = useStore();
  const { getOPD } = useOrganizations();
  const { unit } = usePdFilter();
  const activities = ownActivities(state, session).filter((a) => !unit || a.opdId === unit);
  const [activityId, setActivityId] = useState(
    item?.activityId ?? (activities.length === 1 ? activities[0].id : ""),
  );
  const [deadline, setDeadline] = useState(
    item?.deadline ?? activities.find((a) => a.id === activityId)?.deadline ?? "",
  );
  const activity = activities.find((a) => a.id === activityId);
  const others = state.procurement.filter((p) => p.activityId === activityId && p.id !== item?.id);
  return (
    <Form
      title={item ? `Ubah paket ${item.id}` : "Tambah paket pengadaan"}
      submit="Simpan paket"
      onClose={onClose}
      onSave={async (value) => {
        if (!value("name")) {
          notify("Nama paket wajib diisi.");
          return false;
        }
        const entry: Package = {
          ...item,
          id: item?.id ?? `PBJ-${activity?.year}-${crypto.randomUUID().slice(0, 8)}`,
          activityId,
          name: value("name"),
          method: value("method"),
          stage: Number(value("stage")),
          budget: Number(value("budget")),
          deadline,
        };
        const ok = await setState((s) => ({ ...s, procurement: upsert(s.procurement, entry) }));
        if (ok) notify("Paket pengadaan disimpan.");
        return ok;
      }}
    >
      <Field label="Kegiatan (ROK)">
        <select
          name="activityId"
          required
          value={activityId}
          onChange={(e) => {
            setActivityId(e.target.value);
            if (!item) setDeadline(activities.find((a) => a.id === e.target.value)?.deadline ?? "");
          }}
        >
          <option value="">Pilih kegiatan</option>
          {activities.map((a) => (
            <option key={a.id} value={a.id}>
              {crossOpd(session) ? `${getOPD(a.opdId).short} · ` : ""}
              {a.name}
            </option>
          ))}
        </select>
      </Field>
      {activity && (
        <p className="helper">
          Pagu kegiatan {money(activity.budget)}; {others.length} paket lain senilai{" "}
          {money(others.reduce((sum, p) => sum + p.budget, 0))}.
        </p>
      )}
      <Field label="Nama paket">
        <input name="name" required maxLength={300} defaultValue={item?.name} />
      </Field>
      <div className="form-grid">
        <Field label="Metode pemilihan">
          <select name="method" required defaultValue={item?.method ?? ""}>
            <option value="">Pilih metode</option>
            {[...new Set([...methods, ...(item ? [item.method] : [])])].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label="Pagu paket (Rp)">
          <input name="budget" type="number" min="0" required defaultValue={item?.budget} />
        </Field>
        <Field label="Tahapan saat ini">
          <select name="stage" defaultValue={item?.stage ?? 0}>
            {packageStages.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tenggat">
          <input
            name="deadline"
            type="date"
            required
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </Field>
      </div>
    </Form>
  );
}

export function FindingForm({ item, onClose }: { item?: Finding; onClose: () => void }) {
  const { state, setState, notify } = useStore();
  const { opd, unit } = usePdFilter();
  const today = todayWita();
  const [type, setType] = useState(item?.type ?? "Administratif");
  const [received, setReceived] = useState(item?.date ?? today);
  const [deadline, setDeadline] = useState(item?.deadline ?? findingDeadline(type, received));
  const recount = (nextType: string, nextDate: string) => {
    setType(nextType);
    setReceived(nextDate);
    if (nextDate && nextType in findingRules) setDeadline(findingDeadline(nextType, nextDate));
  };
  const rule = findingRules[type];
  return (
    <Form
      title={item ? `Ubah temuan ${item.id}` : "Tambah temuan LHP"}
      submit="Simpan temuan"
      onClose={onClose}
      onSave={async (value) => {
        const id = item?.id ?? value("id").replace(/\s+/g, " ");
        if (!item && state.lhp.some((l) => l.id.toLowerCase() === id.toLowerCase())) {
          notify("Nomor temuan ini sudah digunakan.");
          return false;
        }
        if (!value("finding") || !value("recommendation")) {
          notify("Temuan dan rekomendasi wajib diisi.");
          return false;
        }
        const entry: Finding = {
          status: "Open",
          action: "",
          evidence: [],
          ...item,
          id,
          opdId: value("opdId"),
          type,
          finding: value("finding"),
          recommendation: value("recommendation"),
          date: received,
          deadline,
          rule: rule?.days ?? item?.rule ?? 30,
          tgr: type === "TGR" ? Number(value("tgr")) : 0,
          history: [
            ...(item?.history ?? []),
            { date: today, text: item ? "Data temuan diperbarui." : "Temuan dicatat." },
          ],
        };
        const ok = await setState((s) => ({ ...s, lhp: upsert(s.lhp, entry) }));
        if (ok) notify("Temuan LHP disimpan.");
        return ok;
      }}
    >
      <div className="form-grid">
        <Field label="Nomor temuan">
          <input
            name="id"
            required
            disabled={!!item}
            maxLength={100}
            // Garis bawah tidak diterima: folder bukti mengganti "/" dengan "_".
            pattern="[A-Za-z0-9][A-Za-z0-9\/\. \-]*"
            title="Huruf, angka, garis miring, titik, spasi, dan tanda hubung"
            placeholder="mis. LHP/2027/01"
            defaultValue={item?.id}
          />
        </Field>
        <Field label="Perangkat Daerah">
          <select name="opdId" required defaultValue={item?.opdId ?? unit}>
            <option value="">Pilih perangkat daerah</option>
            {opd.map((o) => (
              <option key={o.id} value={o.id}>
                {o.short}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Jenis temuan">
          <select name="type" value={type} onChange={(e) => recount(e.target.value, received)}>
            {[...new Set([...Object.keys(findingRules), type])].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal LHP diterima">
          <input
            name="date"
            type="date"
            required
            max={today}
            value={received}
            onChange={(e) => recount(type, e.target.value)}
          />
        </Field>
        <Field label="Tenggat tindak lanjut">
          <input
            name="deadline"
            type="date"
            required
            min={received}
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </Field>
        {type === "TGR" && (
          <Field label="Nilai TGR (Rp)">
            <input name="tgr" type="number" min="1" required defaultValue={item?.tgr || undefined} />
          </Field>
        )}
      </div>
      <p className="helper">
        {rule &&
          `Tenggat dihitung ${rule.days} ${rule.unit} sejak LHP diterima${
            rule.unit === "hari kerja" ? ", belum memperhitungkan hari libur nasional" : ""
          }. `}
        Satu nomor untuk satu temuan; bila satu LHP memuat beberapa temuan, tambahkan akhiran, misalnya
        LHP/2027/01-1.
      </p>
      <Field label="Temuan pemeriksaan">
        <textarea name="finding" required maxLength={4000} defaultValue={item?.finding} />
      </Field>
      <Field label="Rekomendasi">
        <textarea name="recommendation" required maxLength={4000} defaultValue={item?.recommendation} />
      </Field>
    </Form>
  );
}

export function MilestoneForm({
  activity,
  item,
  onClose,
}: {
  activity: Activity;
  item?: Milestone;
  onClose: () => void;
}) {
  const { state, setState, notify } = useStore();
  const left =
    100 -
    state.milestones
      .filter((m) => m.activityId === activity.id && m.id !== item?.id)
      .reduce((sum, m) => sum + m.weight, 0);
  return (
    <Form
      title={item ? "Ubah tonggak capaian" : "Tambah tonggak capaian"}
      submit="Simpan tonggak"
      onClose={onClose}
      onSave={async (value) => {
        const weight = Number(value("weight"));
        if (!value("name")) {
          notify("Nama tonggak wajib diisi.");
          return false;
        }
        if (weight > left) {
          notify(`Jumlah bobot tonggak satu kegiatan maksimal 100%. Sisa bobot ${left}%.`);
          return false;
        }
        const entry: Milestone = {
          actual: 0,
          ...item,
          id: item?.id ?? crypto.randomUUID(),
          activityId: activity.id,
          name: value("name"),
          deadline: value("deadline"),
          weight,
          target: Number(value("target")),
        };
        const ok = await setState((s) => ({ ...s, milestones: upsert(s.milestones, entry) }));
        if (ok) notify("Tonggak capaian disimpan.");
        return ok;
      }}
    >
      <Field label="Nama tonggak">
        <input name="name" required maxLength={200} defaultValue={item?.name} />
      </Field>
      <div className="form-grid">
        <Field label="Tenggat tonggak">
          <input
            name="deadline"
            type="date"
            required
            min={activity.start}
            max={activity.deadline}
            defaultValue={item?.deadline ?? activity.deadline}
          />
        </Field>
        <Field label="Bobot (%)">
          <input name="weight" type="number" min="0" max="100" step="0.01" required defaultValue={item?.weight} />
        </Field>
        <Field label="Target (%)">
          <input name="target" type="number" min="0" max="100" step="0.01" required defaultValue={item?.target ?? 100} />
        </Field>
      </div>
      <p className="helper">
        Sisa bobot kegiatan ini {left}%. {left <= 0 && "Kurangi bobot tonggak lain lebih dahulu untuk menambah tonggak berbobot."}
      </p>
    </Form>
  );
}
