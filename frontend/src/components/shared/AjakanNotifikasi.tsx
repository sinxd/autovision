import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { aktifkanPush, pastikanLangganan, pushDidukung, statusPush } from "@/lib/push";

// Kartu ajakan "Aktifkan notifikasi?" untuk semua peran (26 Nov 2026).
// Popup izin browser baru muncul setelah tombol "Aktifkan" diklik, karena
// browser cenderung memblokir permintaan izin yang muncul tiba-tiba.
const KUNCI_TUNDA = "av_ajakan_notifikasi";
const TUNDA_HARI = 3;

const sedangDitunda = () => {
  try { return Number(localStorage.getItem(KUNCI_TUNDA) || 0) > Date.now(); } catch { return false; }
};
const tunda = () => {
  try { localStorage.setItem(KUNCI_TUNDA, String(Date.now() + TUNDA_HARI * 86400000)); } catch { /* abaikan */ }
};

export function AjakanNotifikasi() {
  const { user } = useAuth();
  const [tampil, setTampil] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTampil(false);
    if (!user?.id || !pushDidukung()) return;
    let batal = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      // Izin sudah diberikan: tautkan browser ini ke akun yang login, tanpa bertanya lagi.
      if (Notification.permission === "granted") {
        pastikanLangganan().catch(() => {});
        return;
      }
      const status = await statusPush();
      if (batal || status !== "belum" || sedangDitunda()) return;
      timer = setTimeout(() => { if (!batal) setTampil(true); }, 1500);
    })();
    return () => { batal = true; if (timer) clearTimeout(timer); };
  }, [user?.id]);

  if (!tampil) return null;

  const aktifkan = async () => {
    setBusy(true);
    try {
      const hasil = await aktifkanPush();
      if (hasil === "aktif") toast.success("Notifikasi aktif. Kabar terbaru akan muncul walau AutoVision tidak dibuka.");
      else if (hasil === "diblokir") toast.error("Notifikasi diblokir di browser. Izinkan lewat ikon gembok di samping alamat web.");
      else if (hasil === "belum") tunda();
      setTampil(false);
    } catch {
      toast.error("Gagal mengaktifkan notifikasi. Coba lagi dari halaman Profil.");
      setTampil(false);
    } finally {
      setBusy(false);
    }
  };

  const nanti = () => { tunda(); setTampil(false); };

  return (
    <div
      role="dialog"
      aria-label="Aktifkan notifikasi"
      className="fixed bottom-4 left-4 right-4 z-[60] sm:right-auto sm:w-[380px] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10"
    >
      <button
        type="button"
        onClick={nanti}
        aria-label="Tutup"
        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
      >
        <X size={16} />
      </button>
      <div className="flex gap-3 pr-6">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0b1b3b] text-white">
          <BellRing size={18} />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-slate-900">Aktifkan notifikasi?</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Dapat kabar booking, jadwal inspeksi, laporan, dan pesan baru walau AutoVision sedang tidak dibuka.
          </p>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={nanti} disabled={busy}>Nanti saja</Button>
        <Button onClick={aktifkan} disabled={busy} className="bg-blue-600 hover:bg-blue-700">
          {busy ? "Memproses…" : "Aktifkan"}
        </Button>
      </div>
    </div>
  );
}
