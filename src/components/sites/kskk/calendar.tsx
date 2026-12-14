"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { calendarHref, monthNames, todayWita } from "@/lib/kskk/workflow";
import { Modal } from "./shared";
import { useStore } from "./store";

/** Tahun sekitar tahun aktif, tahun yang dipilih, dan tahun dokumen yang tersedia. */
export function CalendarYearOptions({ value }: { value: string }) {
  const { state } = useStore();
  const years = new Set([
    ...Array.from({ length: 21 }, (_, i) => Number(state.settings.year) - 10 + i),
    Number(value),
    Number(todayWita().slice(0, 4)),
    ...state.stageDocuments.map((document) => {
      const stage = state.stages.find((s) => s.id === document.stageId);
      return Number(document.year) + (stage?.yearOffset ?? 0);
    }),
  ]);
  return [...years]
    .filter((year) => Number.isInteger(year) && year >= 1000 && year <= 9999)
    .sort((a, b) => a - b)
    .map((year) => <option key={year} value={year}>{year}</option>);
}

export function CalendarButton() {
  const { state } = useStore();
  const today = todayWita();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(state.settings.year));
  const [month, setMonth] = useState(Number(today.slice(5, 7)) - 1);
  const firstDay = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const weeks = Math.ceil((firstDay + days) / 7);
  const moveMonth = (offset: number) => {
    const next = new Date(Date.UTC(year, month + offset, 1));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth());
  };

  return (
    <>
      <button
        type="button"
        className="fiscal calendar-trigger"
        aria-label={`Buka kalender, tahun anggaran ${state.settings.year}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <CalendarDays size={16} />
        <span>TA {state.settings.year}</span>
        <ChevronDown size={12} className="calendar-trigger-chevron" />
      </button>
      {open && createPortal(
        <Modal title="Kalender" onClose={() => setOpen(false)}>
          <div className="calendar-picker">
            <div className="calendar-controls">
              <button
                className="icon-btn"
                aria-label="Bulan sebelumnya"
                disabled={year === 1000 && month === 0}
                onClick={() => moveMonth(-1)}
              >
                <ChevronLeft size={18} />
              </button>
              <label>
                Bulan
                <select aria-label="Bulan kalender" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                  {monthNames.map((name, index) => <option key={name} value={index}>{name}</option>)}
                </select>
              </label>
              <label>
                Tahun
                <select aria-label="Tahun kalender" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  <CalendarYearOptions value={String(year)} />
                </select>
              </label>
              <button
                className="icon-btn"
                aria-label="Bulan berikutnya"
                disabled={year === 9999 && month === 11}
                onClick={() => moveMonth(1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <p className="calendar-caption" aria-live="polite">{monthNames[month]} {year}</p>
            <table className="month-calendar" aria-label={`${monthNames[month]} ${year}`}>
              <thead>
                <tr>
                  {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => <th key={day} scope="col">{day}</th>)}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: weeks }, (_, week) => (
                  <tr key={week}>
                    {Array.from({ length: 7 }, (_, weekday) => {
                      const day = week * 7 + weekday - firstDay + 1;
                      if (day < 1 || day > days) return <td key={weekday} />;
                      const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      return (
                        <td key={weekday}>
                          <time dateTime={date} aria-current={date === today ? "date" : undefined}>{day}</time>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="calendar-actions">
              <button className="btn" onClick={() => {
                setYear(Number(today.slice(0, 4)));
                setMonth(Number(today.slice(5, 7)) - 1);
              }}>Hari ini</button>
              <Link className="btn primary" href={`${calendarHref}?workYear=${year}`} onClick={() => setOpen(false)}>
                Lihat tahapan {year}<ChevronRight size={15} />
              </Link>
            </div>
          </div>
        </Modal>,
        document.body,
      )}
    </>
  );
}
