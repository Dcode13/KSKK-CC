"use client";
import { useState } from "react";
/*
 * Logo KSKK sebagai SVG inline (dijiplak dari public/sites/kskk/logo.png): langsung tampil bersama
 * HTML pertama tanpa menunggu unduhan gambar, dan tiap bagiannya dapat dianimasikan sendiri.
 */
const red =
  "M771 11c-39 12-189 54-260 72c-13 3-28 7-33 9c-92 23-200 45-259 52c-8 1-11 2-11 3c-1 2-3 13-5 22c-11 63-18 133-20 202l0 25l3-6c2-3 3-6 3-7c0-3 2 0 12 17c23 42 88 160 94 171c3 7 32 59 47 86c40 74 52 97 53 97c1 1 1-27 1-74l0-75l59 0l58 0l0 195l0 195l-58 0l-59 0l0-83c0-53 0-83-1-82c-1 1-6 15-12 31c-12 29-21 55-27 70c-18 44-17 36-6 52c94 132 233 235 399 296c24 9 37 13 38 12c0 0 1-123 2-274c0-150 1-388 2-529c0-141 1-305 2-366l0-111l-6 0c-3-1-7-1-8-1c-2-1-6 0-8 1zM682 593c58 10 77 34 79 100l0 23l-47 0l-47 0l0-18c0-35-3-41-15-41c-14 0-20 11-19 34c1 25 7 32 40 52c82 49 96 70 95 145c0 33 0 40-6 55c-25 68-177 71-209 3c-8-15-11-34-12-71l0-27l47 0l47 0l0 25c0 47 2 55 15 57c18 2 27-17 22-52c-3-23-6-27-56-60c-47-32-55-39-65-57c-18-33-17-101 1-130c20-32 73-48 130-38zM205 634c0 3 5 25 10 45c12 52 28 99 46 143c4 9 8 18 8 19c2 4 2 4 6-6c3-5 6-13 9-19c3-5 7-15 10-22l6-13l-6-9c-11-18-38-62-46-74c-4-6-15-23-24-37c-21-32-19-30-19-27z";
const orange =
  "M804 11l-4 0l-1 17c0 9 1 111 2 226c1 188 4 930 4 1007c0 36-3 33 25 23c182-66 325-171 417-307l6-9l-4-12c-3-7-7-20-11-29c-3-8-7-21-10-28c-2-7-7-19-9-28c-10-26-14-37-15-39c-1-1-1 27-1 81l0 82l-54 0l-54 0l0-195l0-195l54 0l54 0l0 75c0 69 1 74 2 72c1-1 15-28 30-60c16-32 30-58 30-59c0 0 21-41 46-92c69-136 80-158 81-158c1 1 4 6 6 14c13 33 12 33 12-1c0-26 0-37-3-81c-3-51-9-102-18-150c-4-22-4-20-7-20c-23 0-138-22-215-41c-39-9-95-23-115-29c-12-3-45-11-55-14c-4-1-19-5-32-9c-14-4-29-8-34-9c-12-4-57-17-70-21c-6-1-18-5-27-7c-15-5-20-6-30-4zM926 608c1 0 1 33 1 73c0 42 0 71 1 70c0-1 2-6 4-12c1-5 5-17 8-26c3-9 11-35 17-59c7-23 14-43 14-45l1-3l47 0c35 0 47 0 47 1c0 1-8 26-18 55c-17 52-34 104-37 115c-2 5-2 5 3 23c3 10 12 39 19 63c7 24 13 46 14 47c0 1 3 10 6 18c2 9 7 25 10 34c7 26 9 31 8 32c0 1-23 1-51 1l-52 0l-1-3c0-2-9-36-19-76c-9-39-18-74-19-77c-1-5-2-2-2 75c0 44-1 81-1 81c0 0-23 0-50 0l-50-1l-1-194l0-194l50 0c45 0 51 0 51 2zM1382 625c-5 9-12 21-16 27c-11 20-27 47-34 59c-4 6-15 25-24 41l-17 29l4 10c5 12 21 50 23 54c2 4 2 4 7-8c25-55 48-129 62-198c7-33 6-33-5-14z";
const arrow =
  "M1231 317c-7 3-29 7-58 11c-10 1-62 8-72 9c-17 2-16 2-16 5c0 2 4 5 17 14c8 6 16 12 17 12c1 1-1 3-8 8c-5 4-13 11-19 15c-47 36-128 70-222 93c-26 6-53 11-65 13c-4 0-12 2-18 3c-19 3-43 6-75 9c-77 7-165-7-201-32c-44-30-50-58-18-83c7-5-4-4-14 2c-76 39-47 100 64 136c146 48 454-8 603-110c7-4 12-8 13-8c2 3 3 23 2 40c0 9-1 15-1 16c6 5 28-26 44-64c15-36 35-91 33-91c-1 0-4 1-6 2z";
/** Siluet perisai: asal riak, sekaligus alas putih agar riak tidak tembus lewat huruf. */
const shield =
  "M797 8C610 66 380 126 207 146C170 340 170 560 270 843C345 1055 560 1210 797 1294C1034 1210 1249 1055 1324 843C1424 560 1424 340 1387 146C1214 126 984 66 797 8Z";
/**
 * Layar pembuka. Memudar di atas halaman yang sudah siap, jadi tidak menunda aplikasi; muncul lagi
 * setiap kali data dimuat ulang dari awal (masuk, keluar, muat ulang).
 */
export function LoadingScreen({ done }: { done: boolean }) {
  const [shown, setShown] = useState(!done);
  if (!done && !shown) setShown(true);
  if (!shown) return null;
  return (
    <div
      className={done ? "splash leaving" : "splash"}
      role="status"
      aria-hidden={done}
      onAnimationEnd={(e) => {
        if (done && e.target === e.currentTarget) setShown(false);
      }}
    >
      <svg
        className="splash-logo"
        viewBox="173 0 1250 1302"
        role="img"
        aria-label="Menyiapkan aplikasi…"
      >
        <defs>
          <linearGradient id="splash-edge">
            <stop offset="0.35" stopColor="#e6212b" />
            <stop offset="0.65" stopColor="#eb6123" />
          </linearGradient>
          <linearGradient id="splash-light">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.6" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id="splash-color">
            <path d={red} />
            <path d={orange} />
          </clipPath>
          {/* Goresan tebal sepanjang panah; menggesernya membuat panah melesat. */}
          <mask id="splash-sweep">
            <path
              className="splash-sweep"
              d="M522 368C425 400 415 470 500 503C700 575 1000 500 1264 294"
              pathLength={1}
            />
          </mask>
        </defs>
        <path className="splash-ripple" d={shield} />
        <path className="splash-ripple late" d={shield} />
        <path className="splash-base" d={shield} />
        <path className="splash-half left" fill="#e6212b" d={red} />
        <path className="splash-half right" fill="#eb6123" d={orange} />
        <g clipPath="url(#splash-color)">
          <rect className="splash-shine" x="-420" y="-60" width="380" height="1420" />
        </g>
        <g className="splash-target">
          <ellipse cx="798" cy="252" rx="215" ry="204.5" fill="#fff" />
          <ellipse
            className="splash-ring"
            cx="798"
            cy="252"
            rx="153"
            ry="145"
            fill="none"
            stroke="#eb6123"
            strokeWidth="26"
          />
          <ellipse
            className="splash-dot"
            cx="798"
            cy="252"
            rx="50"
            ry="48"
            fill="#eb6123"
          />
        </g>
        <g mask="url(#splash-sweep)">
          <path fill="#fff" d={arrow} />
        </g>
      </svg>
    </div>
  );
}
