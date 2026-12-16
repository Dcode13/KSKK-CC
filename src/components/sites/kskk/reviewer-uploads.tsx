"use client";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, FolderOpen } from "lucide-react";
import { reviewerUploads } from "@/lib/kskk/reviewer-uploads";
import type { Reviewer } from "@/lib/kskk/reviewers";
import { EvidenceFiles } from "./evidence";
import { PageHeader, Status } from "./shared";
import { date, useStore } from "./store";

export function ReviewerUploads({ reviewer }: { reviewer: Reviewer }) {
  const { state } = useStore();
  const params = useSearchParams();
  const units = useMemo(() => reviewerUploads(state, reviewer), [state, reviewer]);
  const [unit, setUnit] = useState(params.get("opd") ?? "");
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [presence, setPresence] = useState("");
  const search = query.trim().toLowerCase();
  const years = new Set<string>();
  const rows = units.map((u) => {
    const matchesUnit = [u.name, u.short].some((text) => text.toLowerCase().includes(search));
    const documents = u.documents.flatMap((doc) => {
      const match = matchesUnit || [doc.title, doc.detail].some((text) => text.toLowerCase().includes(search));
      const files = doc.files.filter((file) => {
        const uploaded = file.date.slice(0, 4);
        years.add(uploaded);
        return (!year || uploaded === year) && (match || file.name.toLowerCase().includes(search));
      }).sort((a, b) => b.date.localeCompare(a.date));
      return files.length ? [{ ...doc, files }] : [];
    }).sort((a, b) => b.files[0].date.localeCompare(a.files[0].date));
    return { ...u, documents, matchesUnit, count: documents.reduce((n, d) => n + d.files.length, 0) };
  });
  const selected = unit && rows.some((u) => u.id === unit) ? unit : "";
  const visible = rows.filter((u) => {
    if (selected && u.id !== selected) return false;
    if (u.count) return presence !== "kosong";
    return !!u.id && u.matchesUnit && presence !== "ada";
  });
  return (
    <>
      <PageHeader
        eyebrow={`INSTRUMEN MONEV · ${reviewer.title}`}
        title="Unggahan PD"
        description="Pilih perangkat daerah untuk melihat dokumen dan membuka atau mengunduh berkas dari seluruh kelompok di dimensi ini."
      />
      <div className="filters">
        <label>
          Perangkat Daerah
          <select value={selected} onChange={(e) => setUnit(e.target.value)}>
            <option value="">Semua PD</option>
            {units.filter((u) => u.id).map((u) => <option key={u.id} value={u.id}>{u.short}</option>)}
          </select>
        </label>
        <label>
          Tahun unggah
          <select value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">Semua tahun</option>
            {[...years].sort().reverse().map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
        <label>
          Status unggahan
          <select value={presence} onChange={(e) => setPresence(e.target.value)}>
            <option value="">Semua status</option>
            <option value="ada">Sudah mengunggah</option>
            <option value="kosong">Belum mengunggah</option>
          </select>
        </label>
        <label>
          Cari
          <input type="search" placeholder="PD, dokumen, atau berkas" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <section className="panel pd-uploads">
        <div className="panel-heading">
          <h2>Daftar unggahan</h2>
          <strong aria-live="polite">{visible.reduce((n, u) => n + u.count, 0)} berkas</strong>
        </div>
        {visible.map((u) => {
          const latest = u.documents[0]?.files[0];
          const summary = (
            <>
              <FolderOpen size={20} aria-hidden />
              <div>
                <strong>{u.short}</strong>
                <small>{u.name}</small>
              </div>
              {latest ? (
                <>
                  <span>{u.count} berkas · terakhir {date(latest.date)}</span>
                  <ChevronDown className="pd-toggle" size={17} aria-hidden />
                </>
              ) : <span>Belum ada unggahan</span>}
            </>
          );
          return latest ? (
            <details key={u.id} open={!!selected || !!search}>
              <summary>{summary}</summary>
              {u.documents.map((doc) => (
                <article key={doc.files[0].id}>
                  <div className="pd-document">
                    <strong>{doc.title}</strong>
                    <Status value={doc.status} />
                  </div>
                  <small>{doc.detail}</small>
                  <EvidenceFiles files={doc.files} target={doc.target} editable={false} />
                </article>
              ))}
            </details>
          ) : <div key={u.id} className="pd-no-files">{summary}</div>;
        })}
        {!visible.length && <p className="empty">Tidak ada hasil yang sesuai dengan filter.</p>}
      </section>
    </>
  );
}
