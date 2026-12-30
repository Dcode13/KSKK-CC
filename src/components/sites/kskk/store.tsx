"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction,
} from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  errorMessage,
  loadProfile,
  loadState,
  persistState,
  runDailyEws,
} from "@/lib/supabase/repository";
import {
  emptyState,
  type AppState,
  type Organization,
  type Profile,
} from "@/lib/supabase/types";
import { actingAs, reviewDuties, scopeState, type Duty } from "@/lib/kskk/duties";
import { inbox } from "@/lib/kskk/workflow";
import { LoadingScreen } from "./loading-screen";
import { ChatSession } from "./chatbot";
import type { DemoLogin } from "./demo-accounts";
export { roles } from "@/lib/supabase/types";
export type { Activity } from "@/lib/supabase/types";
export const money = (n: number) =>
  `Rp ${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
export const percent = (n: number) =>
  `${n.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
export const date = (s: string) =>
  new Date(s + "T00:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const score = (o: Organization, weights = [25, 25, 25, 25]) =>
  o.scores.reduce((sum, v, i) => sum + (v * weights[i]) / 100, 0);
/**
 * Pembaruan otomatis: perubahan dari akun lain tampil tanpa memuat ulang halaman. Supabase Realtime
 * memicu pemuatan segera; saat Realtime terputus, data dimuat berkala, dan selalu dimuat saat tab
 * kembali aktif. Pemuatan berjalan di latar belakang dan mengantre di belakang penyimpanan.
 */
const realtimeDelay = 800; // menghimpun perubahan beberapa tabel dari satu penyimpanan
const pollWhileOffline = 30_000;
const pollWhileLive = 120_000; // pengaman bila ada pesan Realtime yang terlewat
const wakeAfter = 5_000;
const StoreContext = createContext<{
  state: AppState;
  setState: (update: SetStateAction<AppState>) => Promise<boolean>;
  /** Profil akun menurut tugas yang sedang dibuka. */
  session: Profile | null;
  /** Tugas akun Kepala PD yang juga pemeriksa; kosong untuk akun dengan satu tugas. */
  duties: { duty: Duty; label: string; pending: number }[];
  duty: Duty;
  setDuty: (duty: Duty) => void;
  sessionEmail: string;
  demoLogin?: DemoLogin;
  selectedPd: string;
  setSelectedPd: (id: string) => void;
  ready: boolean;
  saving: boolean;
  error: string;
  configured: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<boolean>;
  refresh: () => Promise<boolean>;
  updateProfile: (name: string) => Promise<boolean>;
  run: (action: () => Promise<void>, success?: string) => Promise<boolean>;
  notify: (text: string) => void;
} | null>(null);
export function Store({ children, demoLogin }: { children: ReactNode; demoLogin?: DemoLogin }) {
  // Data lengkap akun; `state` di bawah hanya memuat bagian untuk tugas yang sedang dibuka.
  const [account, renderState] = useState<AppState>(emptyState);
  const [selectedPd, setSelectedPd] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [duty, chooseDuty] = useState<Duty>("");
  const [sessionEmail, setSessionEmail] = useState("");
  const [ready, setReady] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState("");
  const stateRef = useRef(account),
    userId = useRef<string | null>(null),
    generation = useRef(0),
    queue = useRef<Promise<unknown>>(Promise.resolve()),
    lastSync = useRef(0),
    live = useRef(false);
  const configured = isSupabaseConfigured();
  const hydrate = useCallback(async (id: string | null) => {
    const request = ++generation.current;
    userId.current = id;
    setReady(false);
    setError("");
    setProfile(null);
    stateRef.current = emptyState();
    renderState(stateRef.current);
    try {
      if (id) {
        const profile = await loadProfile(id);
        // Evaluasi EWS harian berjalan sekali per hari; kegagalannya tidak memblokir aplikasi.
        await runDailyEws().catch((e) =>
          setToast("Evaluasi peringatan dini harian gagal: " + errorMessage(e)),
        );
        const data = await loadState(profile.role);
        if (request !== generation.current) return;
        const savedPd = sessionStorage.getItem("kskk:pd:" + id);
        setSelectedPd(data.opd.find((o) => o.id === savedPd)?.id ?? "");
        // Akun pemeriksa langsung membuka dasbor pemeriksaannya, atau tugas yang terakhir dipilih di tab ini.
        const own = reviewDuties(profile).map((r): Duty => r.code);
        const savedDuty = sessionStorage.getItem("kskk:tugas:" + id);
        chooseDuty(savedDuty === "" ? "" : own.find((code) => code === savedDuty) ?? own[0] ?? "");
        setProfile(profile);
        stateRef.current = data;
        renderState(data);
        lastSync.current = Date.now();
      }
    } catch (e) {
      if (request === generation.current) setError(errorMessage(e));
    } finally {
      if (request === generation.current) setReady(true);
    }
  }, []);
  useEffect(() => {
    if (!configured) {
      queueMicrotask(() => setReady(true));
      return;
    }
    const {
      data: { subscription },
    } = getSupabase().auth.onAuthStateChange((event, auth) => {
      setSessionEmail(auth?.user.email ?? "");
      if (
        event === "INITIAL_SESSION" ||
        event === "SIGNED_OUT" ||
        auth?.user.id !== userId.current
      ) {
        queueMicrotask(() => {
          void hydrate(auth?.user.id ?? null);
        });
      }
    });
    const requestGeneration = generation;
    return () => {
      subscription.unsubscribe();
      ++requestGeneration.current;
    };
  }, [configured, hydrate]);
  /** Memuat data terbaru di latar belakang; gangguan sesaat dicoba lagi pada pemicu berikutnya. */
  const role = profile?.role;
  const session = useMemo(() => profile && actingAs(profile, duty), [profile, duty]);
  const state = useMemo(
    () => (profile && session ? scopeState(account, profile, session) : account),
    [account, profile, session],
  );
  const duties = useMemo(() => {
    const reviews = profile ? reviewDuties(profile) : [];
    if (!profile || !reviews.length) return [];
    return [{ duty: "" as Duty, label: "Kepala PD" }, ...reviews.map((r) => ({ duty: r.code as Duty, label: r.title }))]
      .map((item) => {
        const actor = actingAs(profile, item.duty);
        return { ...item, pending: inbox(scopeState(account, profile, actor), actor).length };
      });
  }, [account, profile]);
  const setDuty = (next: Duty) => {
    sessionStorage.setItem("kskk:tugas:" + profile?.id, next);
    chooseDuty(next);
  };
  const sync = useCallback(() => {
    const actor = userId.current,
      request = generation.current;
    if (!actor) return;
    queue.current = queue.current.then(async () => {
      const current = () =>
        actor === userId.current && request === generation.current;
      if (!current()) return;
      try {
        const data = await loadState(role);
        if (!current()) return;
        lastSync.current = Date.now();
        if (JSON.stringify(data) === JSON.stringify(stateRef.current)) return;
        stateRef.current = data;
        renderState(data);
      } catch {
        // Jaringan atau sesi terganggu sesaat.
      }
    });
  }, [role]);
  const signedIn = profile?.id;
  useEffect(() => {
    if (!signedIn) return;
    const key = "kskk:pd:" + signedIn;
    if (selectedPd) sessionStorage.setItem(key, selectedPd);
    else sessionStorage.removeItem(key);
  }, [signedIn, selectedPd]);
  useEffect(() => {
    if (!configured || !signedIn) return;
    const supabase = getSupabase();
    const visible = () => document.visibilityState === "visible";
    const stale = (ms: number) => Date.now() - lastSync.current > ms;
    let timer: ReturnType<typeof setTimeout> | undefined,
      missed = false;
    const soon = () => {
      // Tab tersembunyi: cukup dicatat, lalu dimuat saat tab kembali aktif.
      if (!visible()) return void (missed = true);
      clearTimeout(timer);
      timer = setTimeout(sync, realtimeDelay);
    };
    const channel = supabase
      .channel("kskk-data")
      .on("postgres_changes", { event: "*", schema: "public" }, soon)
      .subscribe((status) => {
        const connected = status === "SUBSCRIBED";
        // Tersambung kembali: kejar perubahan selama terputus.
        if (connected && !live.current && stale(wakeAfter)) soon();
        live.current = connected;
      });
    const poll = setInterval(() => {
      if (visible() && stale(live.current ? pollWhileLive : pollWhileOffline))
        sync();
    }, 10_000);
    const wake = () => {
      if (!visible() || !(missed || stale(wakeAfter))) return;
      missed = false;
      sync();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
      live.current = false;
      void supabase.removeChannel(channel);
    };
  }, [configured, signedIn, sync]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(timer);
  }, [toast]);
  const run = (
    action: () => Promise<void>,
    success?: string,
  ): Promise<boolean> => {
    const actor = userId.current;
    const task = queue.current.then(async () => {
      if (!actor || actor !== userId.current) return false;
      setSaving(true);
      let committed = false;
      try {
        await action();
        committed = true;
        const data = await loadState(role);
        if (actor !== userId.current) return false;
        stateRef.current = data;
        renderState(data);
        lastSync.current = Date.now();
        if (success) setToast(success);
        return true;
      } catch (e) {
        if (actor === userId.current) {
          setToast(
            committed
              ? "Perubahan tersimpan, tetapi data terbaru belum dapat dimuat. Muat ulang sebelum mengubah data lagi."
              : errorMessage(e),
          );
          if (committed)
            setError("Perubahan tersimpan. Muat ulang data untuk melanjutkan.");
        }
        return false;
      } finally {
        setSaving(false);
      }
    });
    queue.current = task;
    return task;
  };
  const setState = (update: SetStateAction<AppState>) =>
    run(async () => {
      const before = profile && session ? scopeState(stateRef.current, profile, session) : stateRef.current;
      await persistState(
        before,
        typeof update === "function" ? update(before) : update,
      );
    });
  const login = async (email: string, password: string) => {
    try {
      if (userId.current) await queue.current;
      setToast("");
      const { error } = await getSupabase().auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setToast(userId.current
          ? "Gagal beralih akun. Periksa apakah akun demo tersedia."
          : "Gagal masuk. Periksa email dan kata sandi Anda.");
        return false;
      }
      return true;
    } catch (e) {
      setToast(errorMessage(e));
      return false;
    }
  };
  const logout = async () => {
    const id = userId.current;
    await queue.current;
    const { error } = await getSupabase().auth.signOut({ scope: "local" });
    if (error) {
      setToast(errorMessage(error));
      return false;
    }
    sessionStorage.removeItem("kskk:pd:" + id);
    sessionStorage.removeItem("kskk:tugas:" + id);
    await hydrate(null);
    return true;
  };
  const refresh = async () => {
    await queue.current;
    await hydrate(userId.current);
    return true;
  };
  const updateProfile = (name: string) =>
    run(async () => {
      const { data, error } = await getSupabase()
        .from("profiles")
        .update({ name })
        .eq("id", userId.current!)
        .select("*")
        .single();
      if (error) throw error;
      setProfile(data as Profile);
    }, "Profil berhasil disimpan.");
  return (
    <StoreContext.Provider
      value={{
        state,
        setState,
        session,
        duties,
        duty,
        setDuty,
        sessionEmail,
        demoLogin,
        selectedPd,
        setSelectedPd,
        ready,
        saving,
        error,
        configured,
        login,
        logout,
        refresh,
        updateProfile,
        run,
        notify: setToast,
      }}
    >
      <ChatSession key={session?.id}>{children}</ChatSession>
      <LoadingScreen done={ready} />
      {saving && (
        <div className="save-status" role="status">
          Menyimpan ke basis data…
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button aria-label="Tutup notifikasi" onClick={() => setToast("")}>
            ×
          </button>
        </div>
      )}
    </StoreContext.Provider>
  );
}
export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("Store required");
  return context;
}
export function useOrganizations() {
  const { state } = useStore();
  return {
    opd: state.opd,
    getOPD: (id: string) =>
      state.opd.find((o) => o.id === id) ?? {
        id,
        name: "OPD tidak tersedia",
        short: "OPD tidak tersedia",
        head: "",
        budget: 0,
        scores: [0, 0, 0, 0],
      },
  };
}
