// ─────────────────────────────────────────────────────────────────────────────
// Status MODE SANDBOX (uji coba & screenshot) untuk seluruh halaman.
// Saat menyala: booking boleh hari ini, inspeksi boleh dimulai kapan saja, dan
// customer punya tombol "Simulasi Bayar". Aturan sebenarnya tetap ditegakkan di
// server — konteks ini hanya menyesuaikan tampilan.
// ─────────────────────────────────────────────────────────────────────────────
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import api from "@/lib/api";

type SandboxCtx = {
  sandbox: boolean;
  refresh: () => Promise<void>;
  setSandbox: (aktif: boolean) => Promise<void>;
};

const Ctx = createContext<SandboxCtx>({ sandbox: false, refresh: async () => {}, setSandbox: async () => {} });

export function SandboxProvider({ children }: { children: ReactNode }) {
  const [sandbox, setState] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get("/sandbox");
      setState(!!res.data?.sandbox);
    } catch {
      setState(false);
    }
  }, []);

  // Dipakai saklar di dashboard admin.
  const setSandbox = useCallback(async (aktif: boolean) => {
    const res = await api.put("/sandbox", { enabled: aktif });
    setState(!!res.data?.sandbox);
  }, []);

  useEffect(() => {
    refresh();
    // Sinkron bila admin mengubahnya dari tab/perangkat lain.
    const t = setInterval(refresh, 60000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [refresh]);

  return <Ctx.Provider value={{ sandbox, refresh, setSandbox }}>{children}</Ctx.Provider>;
}

export const useSandbox = () => useContext(Ctx);
