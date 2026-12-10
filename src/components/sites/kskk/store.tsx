"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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
const StoreContext = createContext<{
  state: AppState;
  setState: (update: SetStateAction<AppState>) => Promise<boolean>;
  session: Profile | null;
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
export function Store({ children }: { children: ReactNode }) {
  const [state, renderState] = useState<AppState>(emptyState);
  const [session, setSession] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState("");
  const stateRef = useRef(state),
    userId = useRef<string | null>(null),
    generation = useRef(0),
    queue = useRef<Promise<unknown>>(Promise.resolve());
  const configured = isSupabaseConfigured();
  const hydrate = useCallback(async (id: string | null) => {
    const request = ++generation.current;
    userId.current = id;
    setReady(false);
    setError("");
    setSession(null);
    stateRef.current = emptyState();
    renderState(stateRef.current);
    try {
      if (id) {
        const profile = await loadProfile(id);
        // Evaluasi EWS harian berjalan sekali per hari; kegagalannya tidak memblokir aplikasi.
        await runDailyEws().catch((e) =>
          setToast("Evaluasi peringatan dini harian gagal: " + errorMessage(e)),
        );
        const data = await loadState();
        if (request !== generation.current) return;
        setSession(profile);
        stateRef.current = data;
        renderState(data);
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
        const data = await loadState();
        if (actor !== userId.current) return false;
        stateRef.current = data;
        renderState(data);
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
      const before = stateRef.current;
      await persistState(
        before,
        typeof update === "function" ? update(before) : update,
      );
    });
  const login = async (email: string, password: string) => {
    try {
      const { error } = await getSupabase().auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setToast("Gagal masuk. Periksa surel dan kata sandi Anda.");
        return false;
      }
      return true;
    } catch (e) {
      setToast(errorMessage(e));
      return false;
    }
  };
  const logout = async () => {
    await queue.current;
    const { error } = await getSupabase().auth.signOut({ scope: "local" });
    if (error) {
      setToast(errorMessage(error));
      return false;
    }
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
        .select("id,name,role,opdId,active")
        .single();
      if (error) throw error;
      setSession(data as Profile);
    }, "Profil berhasil disimpan.");
  return (
    <StoreContext.Provider
      value={{
        state,
        setState,
        session,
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
      {children}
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
