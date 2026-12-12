"use client";
import { cloneElement, isValidElement, useEffect, useId, useRef, type ReactNode } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { statusLabel } from "@/lib/kskk/labels";
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="header-actions">{actions}</div>}
    </header>
  );
}
export function KPIs({ items }: { items: (string | number)[][] }) {
  return (
    <div className="kpi-grid admin-section-kpis">
      {items.map(([label, value, detail]) => (
        <div className="kpi" key={label}>
          <div className="kpi-top">
            <span>{label}</span>
            <span className="kpi-icon">
              <ArrowUpRight size={18} />
            </span>
          </div>
          <strong>{value}</strong>
          {detail && <span className="kpi-detail">{detail}</span>}
        </div>
      ))}
    </div>
  );
}
export function Status({ value }: { value: string }) {
  return (
    <span className={`badge badge-${value.toLowerCase().replaceAll(" ", "-")}`}>
      <i />
      {statusLabel(value)}
    </span>
  );
}
export function Progress({ value }: { value: number }) {
  return (
    <div className="progress">
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
export function Table({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const labelId = useId();
  return (
    <label className="field">
      <span id={labelId}>{label}</span>
      {isValidElement<{ "aria-labelledby"?: string }>(children)
        ? cloneElement(children, { "aria-labelledby": labelId })
        : children}
    </label>
  );
}
/** Dialog yang terbuka, dari bawah ke atas: hanya dialog teratas menanggapi Escape dan Tab. */
const openDialogs: HTMLElement[] = [];
export function Modal({
  title,
  children,
  onClose,
  wide = false,
  medium = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  medium?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const dialog = ref.current!;
    const active = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    openDialogs.push(dialog);
    dialog.focus();
    const key = (e: KeyboardEvent) => {
      if (openDialogs.at(-1) !== dialog) return;
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const focusable = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            'button,a,input,select,textarea,[tabindex="0"]',
          ) || [],
        ).filter((e) => !e.hasAttribute("disabled"));
        const first = focusable[0],
          last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      openDialogs.splice(openDialogs.indexOf(dialog), 1);
      // Dialog bertumpuk bisa ditutup bersamaan; halaman digulir lagi setelah semuanya tertutup.
      if (!openDialogs.length) document.body.style.overflow = "";
      document.removeEventListener("keydown", key);
      // Tombol pembuka bisa hilang setelah aksi berhasil; fokus kembali ke dialog di bawahnya.
      if (active?.isConnected) active.focus();
      else openDialogs.at(-1)?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal ${wide ? "wide" : medium ? "medium" : ""}`}
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button
            className="icon-btn"
            aria-label="Tutup dialog"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
export function exportCSV(
  name: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const quote = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(
    [
      "\ufeff" +
        [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n"),
    ],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
