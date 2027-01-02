import { expect, test, type Page } from "@playwright/test";
import organizations from "../src/components/sites/kskk/opd.json";
import { mockSupabase, signIn, tables } from "./support/supabase-mock";

const email = "chatbot@example.test";
const entry = {
  id: "sk", year: "2027", checkCode: "L1.1", opdId: "pupr", reviewer: "D03",
  activity: "SK Pengelola Kegiatan", completedOn: "2027-01-11", result: "Tim ditetapkan",
  status: "Diajukan", reviewNote: "", history: [], version: 1,
};
const dataFor = () => {
  const data = tables({
    opd: organizations,
    apbd_entries: [
      entry, { ...entry, id: "draf", opdId: "kesehatan", status: "Draf" },
      { ...entry, id: "lain", opdId: "pendidikan", reviewer: "D08" },
      { ...entry, id: "rencana", checkCode: "P1.1", opdId: "kominfo", reviewer: "D01", status: "Dikembalikan" },
    ],
  });
  data.settings[0].year = "2027";
  return data;
};
async function ask(page: Page, question: string) {
  const chat = page.getByRole("dialog", { name: "Chatbot KSKK" });
  await chat.getByRole("textbox").fill(question);
  await chat.getByRole("textbox").press("Enter");
  await expect(chat.getByRole("status")).toHaveCount(0);
  return chat.getByRole("log").locator("dl").last();
}

test("angka jawaban chatbot sama dengan grafik di dasbor Bupati", async ({ page }) => {
  const { errors, saved } = await mockSupabase(page, { email, profile: { name: "Bupati", role: "Pimpinan Daerah", opdId: null }, data: dataFor() });
  await signIn(page, email, "Dasbor Bupati");
  const chart = page.getByRole("region", { name: "Pengiriman data PD" });
  const sent = chart.getByRole("region", { name: "Sudah mengirim" }).getByRole("listitem");
  const missing = chart.getByRole("region", { name: "Belum mengirim" }).getByRole("listitem");
  await expect(sent).toHaveCount(3);
  const counts = async () => "Sudah mengirim" + await sent.count() + " PDBelum mengirim" + await missing.count() + " PD";
  const overall = await counts();
  await chart.getByLabel("Tahap APBD").selectOption("P1");
  await expect(sent).toHaveText(["Dinas Kominfo"]);
  const first = await counts();

  await page.getByRole("button", { name: "Chatbot KSKK", exact: true }).click();
  const chat = page.getByRole("dialog", { name: "Chatbot KSKK" });
  await chat.getByRole("button", { name: "PD mana yang belum mengirim?" }).click();
  await expect(chat.getByRole("log").locator("dl")).toHaveText(overall);
  await expect(chat).toContainText("Dinas Kesehatan");
  await expect(await ask(page, "PD mana yg blm mengirim P1")).toHaveText(first);
  await ask(page, "cara kirim bukti P2");
  await expect(chat).toContainText("dikirim oleh Kepala atau Operator PD");
  await chat.getByRole("link", { name: "P2 · Tahapan Perencanaan" }).click();
  await expect(page).toHaveURL(/\/tahapan-perencanaan\?tahap=P2/);
  expect(saved).toEqual([]);
  expect(errors).toEqual([]);
});

test("Operator PD di ponsel mendapat rekomendasi tahap yang terbuka dan hanya data PD-nya", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const data = dataFor();
  data.opd = data.opd.filter((o) => o.id === "kominfo");
  data.apbd_entries = data.apbd_entries.filter((e) => e.opdId === "kominfo");
  const { errors } = await mockSupabase(page, { email, profile: { name: "Operator Kominfo", role: "Operator OPD", opdId: "kominfo" }, data });
  await signIn(page, email);
  await page.goto("/tahapan-perencanaan?tahap=P2");
  await page.getByRole("button", { name: "Chatbot KSKK", exact: true }).click();
  const chat = page.getByRole("dialog", { name: "Chatbot KSKK" });
  await chat.getByRole("button", { name: "Cara mengirim bukti P2" }).click();
  await expect(chat.getByRole("log").getByRole("listitem")).toContainText(["pilih P2", "Isi subkegiatan"]);
  await expect(await ask(page, "apa yang belum dikirim PD saya?")).toContainText("Sudah dikirim1");
  await ask(page, "dinkes sudah kirim belum");
  await expect(chat).toContainText("hanya memuat data Dinas Kominfo");
  await expect(chat).not.toContainText("Dinas PUPR");
  expect(await chat.evaluate((panel) => [...panel.querySelectorAll("*")].every((el) => el.getBoundingClientRect().right <= innerWidth + 1))).toBe(true);
  expect(errors).toEqual([]);
});
