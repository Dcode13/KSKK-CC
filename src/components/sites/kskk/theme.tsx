"use client";
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useServerInsertedHTML } from "next/navigation";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";
const themeKey = "kskk-theme";
const changed = "kskk-theme-change";
/** Dijalankan sebelum halaman digambar, supaya mode malam tidak berkedip terang. */
const themeScript = `try{if(localStorage.getItem("${themeKey}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;

const current = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

function apply(theme: string | null) {
  document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light";
  window.dispatchEvent(new Event(changed));
}

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  return () => window.removeEventListener(changed, listener);
}

/** Memasang pilihan tersimpan sejak HTML pertama, memasangnya lagi bila React menghapusnya (mode pengembangan) dan menyamakan tab lain. */
export function ThemeSync() {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return <script dangerouslySetInnerHTML={{ __html: themeScript }} />;
  });
  useLayoutEffect(() => {
    try {
      apply(localStorage.getItem(themeKey));
    } catch {
      // Penyimpanan browser diblokir: tetap mode terang.
    }
    const sync = (event: StorageEvent) => {
      if (event.key === themeKey) apply(event.newValue);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return null;
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, current, () => "light") === "dark";
  const label = dark ? "Aktifkan mode terang" : "Aktifkan mode malam";
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      title={label}
      onClick={() => {
        const next: Theme = dark ? "light" : "dark";
        apply(next);
        try {
          localStorage.setItem(themeKey, next);
        } catch {
          // Pilihan tetap berlaku sampai halaman dimuat ulang.
        }
      }}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
