import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { aktifkanPush, matikanPush, perluLayarUtamaIOS, statusPush, type StatusPush } from "@/lib/push";
import { cn } from "@/lib/utils";

/**
 * Saklar notifikasi push browser di halaman Profil semua peran (26 Nov 2026).
 * Berlaku per perangkat/browser: HP dan laptop diatur masing-masing.
 */
export function PengaturanNotifikasi({ className, headerClassName, contentClassName }: {
  className?: string; headerClassName?: string; contentClassName?: string;
}) {
  const [status, setStatus] = useState<StatusPush | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { statusPush().then(setStatus).catch(() => setStatus("tidak-didukung")); }, []);

  const ubah = async (nyala: boolean) => {
    setBusy(true);
    try {
      if (nyala) {
        const hasil = await aktifkanPush();
        setStatus(hasil);
        if (hasil === "aktif") toast.success("Notifikasi aktif di perangkat ini.");
        if (hasil === "diblokir") toast.error("Notifikasi diblokir di browser. Izinkan lewat ikon gembok di samping alamat web.");
      } else {
        await matikanPush();
        setStatus("belum");
        toast.success("Notifikasi dimatikan di perangkat ini.");
      }
    } catch {
      toast.error("Gagal mengubah pengaturan notifikasi.");
    } finally {
      setBusy(false);
    }
  };

  const tes = async () => {
    try {
      const res = await api.post("/push/tes");
      toast.success(res.data?.message || "Notifikasi uji dikirim.");
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal mengirim notifikasi uji.");
    }
  };

  const keterangan: Record<StatusPush, string> = {
    "aktif": "Kabar booking, jadwal, laporan, dan pesan baru muncul walau AutoVision tidak dibuka.",
    "belum": "Nyalakan agar kabar terbaru muncul sebagai notifikasi di perangkat ini.",
    "diblokir": "Notifikasi diblokir di browser. Izinkan lewat ikon gembok di samping alamat web, lalu muat ulang halaman.",
    "tidak-didukung": perluLayarUtamaIOS()
      ? "Di iPhone/iPad, buka Safari → Bagikan → Tambah ke Layar Utama, lalu buka AutoVision dari ikon tersebut untuk menyalakan notifikasi."
      : "Browser ini belum mendukung notifikasi push.",
    "server-mati": "Notifikasi push belum diaktifkan di server.",
  };

  const aktif = status === "aktif";
  const bisaDiubah = status === "aktif" || status === "belum";

  return (
    <Card className={cn("border-none shadow-sm", className)}>
      <CardHeader className={headerClassName}>
        <CardTitle className="flex items-center gap-2">
          <BellRing size={18} className={aktif ? "text-blue-600" : "text-slate-400"} /> Notifikasi Browser
        </CardTitle>
        <CardDescription>Berlaku untuk perangkat dan browser yang sedang Anda pakai.</CardDescription>
      </CardHeader>
      <CardContent className={contentClassName}>
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="leading-tight">
            <p className="font-bold text-slate-700">
              {status === null ? "Memuat…" : aktif ? "Aktif" : status === "diblokir" ? "Diblokir" : "Nonaktif"}
            </p>
            <p className="text-xs text-slate-500">{status ? keterangan[status] : ""}</p>
          </div>
          <Switch checked={aktif} disabled={busy || !bisaDiubah} onCheckedChange={(v: boolean) => ubah(v)} />
        </div>
        {aktif && (
          <Button variant="outline" size="sm" className="mt-3" onClick={tes}>Kirim notifikasi uji</Button>
        )}
      </CardContent>
    </Card>
  );
}
