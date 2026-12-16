import { defineConfig } from "@playwright/test";

// Next.js membaca konfigurasi Supabase dari lingkungan lokal seperti saat npm run dev.
export default defineConfig({
  testDir: "./e2e-live",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  use: { baseURL: "http://127.0.0.1:3189" },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3189",
    url: "http://127.0.0.1:3189/login",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
