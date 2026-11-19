import { useEffect, useState } from "react";
import { FlaskConical, X } from "lucide-react";
import { useSandbox } from "@/context/SandboxContext";

// Penanda kecil di pojok kanan bawah selama mode sandbox menyala, supaya tidak
// lupa dimatikan. Bisa disembunyikan sementara (per tab browser) agar tidak
// ikut masuk ke screenshot.
export function SandboxBadge() {
  const { sandbox } = useSandbox();
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem("sandbox_badge_hidden") === "1"; } catch { return false; }
  });

  // Muncul lagi setiap kali mode sandbox baru dinyalakan.
  useEffect(() => {
    if (!sandbox) {
      try { sessionStorage.removeItem("sandbox_badge_hidden"); } catch { /* abaikan */ }
      setHidden(false);
    }
  }, [sandbox]);

  if (!sandbox || hidden) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[200] flex items-center gap-2 rounded-full bg-amber-500 pl-3 pr-1.5 py-1.5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-amber-500/30">
      <FlaskConical size={14} />
      Mode Sandbox
      <button
        type="button"
        title="Sembunyikan (mis. saat mengambil screenshot)"
        onClick={() => {
          try { sessionStorage.setItem("sandbox_badge_hidden", "1"); } catch { /* abaikan */ }
          setHidden(true);
        }}
        className="ml-1 rounded-full p-1 hover:bg-white/20"
      >
        <X size={12} />
      </button>
    </div>
  );
}
