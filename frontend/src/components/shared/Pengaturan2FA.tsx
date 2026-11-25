import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { DialogKodeEmail } from "@/components/shared/KodeVerifikasi";
import { cn } from "@/lib/utils";

/**
 * Saklar verifikasi dua langkah (kode login dari email) di halaman Profil semua peran.
 * Menyalakan langsung tersimpan; mematikan perlu kode konfirmasi dari email
 * (server membalas 428 { butuh_kode } lalu permintaan diulang dengan kode).
 */
export function Pengaturan2FA({ className, headerClassName, contentClassName }: {
  className?: string; headerClassName?: string; contentClassName?: string;
}) {
  const [aktif, setAktif] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState<null | { email?: string }>(null);

  useEffect(() => {
    api.get("/auth/profile")
      .then((res) => setAktif(Number(res.data?.two_factor_enabled ?? 1) === 1))
      .catch(() => setAktif(null));
  }, []);

  const simpan = async (nilai: boolean, kode?: string) => {
    setBusy(true);
    try {
      const res = await api.put("/auth/dua-langkah", { aktif: nilai, ...(kode ? { kode } : {}) });
      setAktif(Number(res.data?.two_factor_enabled) === 1);
      setKonfirmasi(null);
      toast.success(res.data?.message || "Pengaturan tersimpan.");
    } catch (e: any) {
      if (e.response?.status === 428 && e.response?.data?.butuh_kode) {
        setKonfirmasi({ email: e.response.data.email });
        toast.info(e.response.data.message);
        return;
      }
      toast.error(e.response?.data?.message || "Gagal menyimpan pengaturan.");
      if (kode) throw e;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className={cn("border-none shadow-sm", className)}>
      <CardHeader className={headerClassName}>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck size={18} className={aktif ? "text-green-600" : "text-slate-400"} /> Verifikasi Dua Langkah
        </CardTitle>
        <CardDescription>
          Saat login dari perangkat baru, selain password Anda juga diminta kode 6 digit yang dikirim ke email.
        </CardDescription>
      </CardHeader>
      <CardContent className={contentClassName}>
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="leading-tight">
            <p className="font-bold text-slate-700">{aktif === null ? "Memuat…" : aktif ? "Aktif" : "Nonaktif"}</p>
            <p className="text-xs text-slate-500">
              {aktif
                ? "Akun lebih aman. Mematikannya perlu kode konfirmasi dari email."
                : "Login cukup dengan email dan password. Disarankan untuk diaktifkan."}
            </p>
          </div>
          <Switch checked={!!aktif} disabled={busy || aktif === null} onCheckedChange={(v: boolean) => simpan(v)} />
        </div>
        <p className="mt-3 text-xs text-slate-400">Login dengan Google tidak memerlukan kode, karena sudah diverifikasi oleh Google.</p>
      </CardContent>
      <DialogKodeEmail
        open={konfirmasi !== null}
        onOpenChange={(o) => { if (!o) setKonfirmasi(null); }}
        judul="Nonaktifkan Verifikasi Dua Langkah"
        email={konfirmasi?.email}
        onKonfirmasi={(kode) => simpan(false, kode)}
        onKirimUlang={async () => {
          try { await api.put("/auth/dua-langkah", { aktif: false }); }
          catch (e: any) {
            if (e.response?.status === 428) { toast.success(e.response.data.message); return; }
            toast.error(e.response?.data?.message || "Gagal mengirim ulang kode.");
            throw e;
          }
        }}
      />
    </Card>
  );
}
