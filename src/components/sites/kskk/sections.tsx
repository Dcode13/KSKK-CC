"use client";
import { PdSelect, usePdFilter } from "./pd-filter";
import { useState } from "react";
import { Download, Eye, Plus, RefreshCw, Search } from "lucide-react";
import rawSections from "./sections.json";
import rawData from "./section-data.json";
import { useStore } from "./store";
import {
  PageHeader,
  KPIs,
  Table,
  Status,
  Modal,
  Field,
  exportCSV,
} from "./shared";
import type { SectionRow as Row } from "@/lib/supabase/types";
import { readsOnly } from "@/lib/kskk/workflow";
import { statusLabel } from "@/lib/kskk/labels";
import { SotkDirectory } from "./sotk-directory";
type Section = { title: string; description: string; category: string };
type Snapshot = {
  title: string;
  kpis: string[][];
  headers: string[];
  rows: string[][];
};
const sections: Record<string, Section> = rawSections;
const snapshots: Record<string, Snapshot> = rawData;
export function AdminSection({
  module,
  section,
}: {
  module: string;
  section: string;
}) {
  const { state, setState, notify, saving, session } = useStore();
  const { unit, shared, opd } = usePdFilter();
  const editable =
    !readsOnly(session) &&
    (session?.role !== "Inspektorat/APIP" || module === "apip") &&
    (module !== "pengaturan" || session?.role === "Admin KSKK");
  const rows = state.sections.filter(
    (row) => row.module === module && row.section === section && (!unit || row.opdId === unit),
  );
  const config = sections[module + ":" + section] ?? sections[section];
  const snapshot = snapshots[`/${module}?section=${section}`];
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("Semua"),
    [detail, setDetail] = useState<Row | null>(null),
    [adding, setAdding] = useState(false);
  if (config && ((module === "opd" && ["master-opd", "pengguna"].includes(section)) ||
    (module === "pengaturan" && ["user-management", "role-hak-akses"].includes(section)))) {
    return session?.role === "Admin KSKK"
      ? <SotkDirectory section={section} title={config.title} />
      : <p role="alert">Halaman ini hanya dapat dibuka oleh Administrator.</p>;
  }
  if (!config || !snapshot)
    return (
      <PageHeader
        title="Halaman tidak ditemukan"
        description="Pilih modul melalui navigasi di samping."
      />
    );
  const filtered = rows.filter(
    (r) =>
      (status === "Semua" || r.status === status) &&
      Object.values(r).join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  const exportData = () => {
    exportCSV(
      section + "-SI-KSKK",
      snapshot.headers.slice(0, 6),
      filtered.map((r) => [
        r.code,
        r.description,
        r.unit,
        r.value,
        r.period,
        statusLabel(r.status),
      ]),
    );
    notify("Data berhasil diekspor ke CSV.");
  };
  return (
    <>
      <PageHeader
        title={config.title}
        description={config.description}
        actions={
          <>
            <button className="btn" onClick={exportData}>
              <Download size={15} />
              Ekspor CSV
            </button>
            <button
              className="btn primary"
              disabled={!editable || saving}
              onClick={() => setAdding(true)}
            >
              <Plus size={15} />
              Tambah / Perbarui
            </button>
          </>
        }
      />
      <KPIs
        items={[
          ["Jumlah Data", rows.length],
          [
            "Terverifikasi",
            rows.filter((r) => r.status === "Terverifikasi").length,
          ],
          [
            "Perlu Perhatian",
            rows.filter((r) =>
              ["Warning", "Critical", "At Risk", "Overdue"].includes(r.status),
            ).length,
          ],
        ]}
      />
      <section className="panel admin-section-panel">
        <div className="panel-heading admin-section-heading">
          <div>
            <h2>Data {config.title}</h2>
            <p>
              Data tersimpan · Tahun Anggaran {state.settings.year} ·{" "}
              {filtered.length} data ditampilkan
            </p>
          </div>
          <button
            className="btn"
            onClick={() => {
              setQuery("");
              setStatus("Semua");
            }}
          >
            <RefreshCw size={14} />
            Atur Ulang
          </button>
        </div>
        <div className="admin-section-toolbar">
          <label className="admin-section-search">
            <Search size={16} />
            <input
              aria-label={`Cari ${config.title}`}
              placeholder={`Cari ${config.title.toLowerCase()}...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {shared && <PdSelect />}
          <select
            aria-label="Saring status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {["Semua", ...new Set(rows.map((r) => r.status))].map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <Table headers={snapshot.headers}>
          {filtered.map((r) => (
            <tr key={r.id}>
              <td>
                <strong>{r.code}</strong>
              </td>
              <td>{r.description}</td>
              <td>{r.unit}</td>
              <td>{r.value}</td>
              <td>{r.period}</td>
              <td>
                <Status value={r.status} />
              </td>
              <td>
                <button className="text-btn" onClick={() => setDetail(r)}>
                  <Eye size={14} />
                  Detail
                </button>
              </td>
            </tr>
          ))}
          {!filtered.length && (
            <tr>
              <td colSpan={7} className="admin-section-empty">
                Tidak ada data sesuai filter.
              </td>
            </tr>
          )}
        </Table>
      </section>
      <div className="info-banner admin-section-note">
        <div>
          <strong>Data Terintegrasi</strong>
          <p>
            Perubahan disimpan ke basis data sesuai hak akses akun Anda. Data
            submenu dikelola terpisah dari kegiatan, pengadaan, dan temuan
            utama.
          </p>
        </div>
      </div>
      {detail && (
        <Modal
          title={`Detail ${config.title}`}
          wide
          onClose={() => setDetail(null)}
        >
          <div className="admin-detail-grid">
            {[
              ["Kode", detail.code],
              ["OPD / Unit", detail.unit],
              ["Nilai / Capaian", detail.value],
              ["Periode / Tenggat", detail.period],
            ].map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="admin-detail-box">
            <span>Uraian</span>
            <h3>{detail.description}</h3>
            <Status value={detail.status} />
          </div>
          <div className="form-actions">
            <button className="btn" onClick={() => setDetail(null)}>
              Tutup
            </button>
            <button
              className="btn primary"
              disabled={!editable || saving}
              onClick={async () => {
                if (
                  !(await setState((s) => ({
                    ...s,
                    sections: s.sections.map((r) =>
                      r.id === detail.id
                        ? { ...r, status: "Terverifikasi" }
                        : r,
                    ),
                  })))
                )
                  return;
                setDetail(null);
                notify("Status data berhasil diperbarui.");
              }}
            >
              Tandai Terverifikasi
            </button>
          </div>
        </Modal>
      )}
      {adding && (
        <Modal
          title={`Tambah / Perbarui ${config.title}`}
          onClose={() => setAdding(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const opdId = String(d.get("unit")) || null;
              const row: Row = {
                id: crypto.randomUUID(),
                module,
                section,
                opdId,
                code: `DATA-${crypto.randomUUID().slice(0, 8)}`,
                description: String(d.get("description")),
                unit:
                  opd.find((o) => o.id === opdId)?.short ??
                  "Tingkat kabupaten",
                value: String(d.get("value")),
                period: String(d.get("period")),
                status: String(d.get("status")),
              };
              if (
                !(await setState((s) => ({
                  ...s,
                  sections: [row, ...s.sections],
                })))
              )
                return;
              setAdding(false);
              notify(`Data ${config.title} berhasil ditambahkan.`);
            }}
          >
            <Field label="Uraian">
              <input
                name="description"
                required
                placeholder={`Masukkan ${config.title.toLowerCase()}`}
              />
            </Field>
            <Field label="OPD / Unit">
              <select name="unit">
                {!unit && [
                  "Admin KSKK",
                  "Inspektorat/APIP",
                ].includes(session?.role ?? "") && (
                  <option value="">Tingkat kabupaten</option>
                )}
                {opd.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.short}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nilai / Capaian">
              <input name="value" defaultValue="75%" required />
            </Field>
            <Field label="Periode / Tenggat">
              <input
                name="period"
                defaultValue={state.settings.year}
                required
              />
            </Field>
            <Field label="Status">
              <select name="status" defaultValue="Dalam Proses">
                {[
                  "On Track",
                  "Dalam Proses",
                  "Terverifikasi",
                  "Warning",
                  "At Risk",
                  "Critical",
                  "Overdue",
                ].map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setAdding(false)}
              >
                Batal
              </button>
              <button className="btn primary" disabled={saving}>
                Simpan Data
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
