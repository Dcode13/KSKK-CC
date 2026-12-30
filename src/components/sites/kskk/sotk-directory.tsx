"use client";

import { useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { responsibilities, roleLabel } from "@/lib/kskk/workflow";
import { reviewDuties } from "@/lib/kskk/duties";
import { errorMessage, loadProfiles } from "@/lib/supabase/repository";
import { roles, type Profile } from "@/lib/supabase/types";
import { exportCSV, PageHeader, Table } from "./shared";
import { useStore } from "./store";

const actsAs = (p: Profile, role: Profile["role"]) =>
  p.role === role || reviewDuties(p).some((r) => r.role === role);

// Data induk dan penugasan dibaca dari opd dan profiles. Perubahan hak akses
// tetap melalui Supabase, terpisah dari formulir catatan submenu.
export function SotkDirectory({ section, title }: { section: string; title: string }) {
  const { state } = useStore();
  const [profiles, setProfiles] = useState<Profile[]>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    let current = true;
    loadProfiles().then(
      (rows) => { if (current) setProfiles(rows); },
      (err) => { if (current) setError(errorMessage(err)); },
    );
    return () => { current = false; };
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (!profiles) return <p role="status">Memuat penugasan…</p>;

  const units = state.opd.slice().sort((a, b) => (a.sotkNo ?? Infinity) - (b.sotkNo ?? Infinity));
  const active = profiles.filter((p) => p.active);
  const assigned = (id: string, role: Profile["role"]) =>
    active.filter((p) => p.opdId === id && p.role === role).map((p) => p.name).join(", ") || "Belum ditugaskan";
  const departments = section === "master-opd";
  const permissions = section === "role-hak-akses";
  const headers = departments
    ? ["No.", "Perangkat daerah", "Tipe", "Kepala PD", "Operator PD"]
    : permissions
      ? ["Peran", "Akun aktif", "Tanggung jawab"]
      : ["Nama profil", "Peran", "Perangkat daerah", "Status"];
  const rows = departments
    ? units.map((o) => [o.sotkNo ?? "—", o.name, o.type ?? "—", assigned(o.id, "Kepala OPD"), assigned(o.id, "Operator OPD")])
    : permissions
      ? roles.map((role) => [roleLabel(role), active.filter((p) => actsAs(p, role)).length, responsibilities[role]])
      : profiles.slice().sort((a, b) => a.name.localeCompare(b.name, "id")).map((p) => [
          p.name, [roleLabel(p.role), ...reviewDuties(p).map((r) => roleLabel(r.role))].join("; "),
          p.opdId ? units.find((o) => o.id === p.opdId)?.name ?? p.opdId : "Tingkat kabupaten",
          p.active ? "Aktif" : "Nonaktif",
        ]);
  const filtered = rows.filter((row) => row.join(" ").toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <>
      <PageHeader
        title={title}
        description={departments
          ? "SOTK Kabupaten Gorontalo Utara sesuai Perda Nomor 1 Tahun 2026, di luar kecamatan."
          : "Penugasan dan status akun mengikuti profil di Supabase."}
        actions={
          <button className="btn" onClick={() => exportCSV(section, headers, filtered)}>
            <Download size={15} /> Ekspor CSV
          </button>
        }
      />
      <section className="panel admin-section-panel">
        <div className="admin-section-toolbar">
          <label className="admin-section-search">
            <Search size={16} />
            <input aria-label={`Cari ${title}`} placeholder={`Cari ${title.toLowerCase()}…`}
              value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <span className="muted">{filtered.length} dari {rows.length}</span>
        </div>
        <Table headers={headers}>
          {filtered.map((row, i) => (
            <tr key={i}>{row.map((value, j) => <td key={j}>{value}</td>)}</tr>
          ))}
          {!filtered.length && (
            <tr><td colSpan={headers.length} className="admin-section-empty">Tidak ada hasil.</td></tr>
          )}
        </Table>
      </section>
    </>
  );
}
