import { useEffect, useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import api from "@/lib/api";
import { cn, formatTanggalJam } from "@/lib/utils";

/**
 * Batas 24 jam pengisian laporan inspeksi (lihat backend/utils/batasInspeksi.js).
 * Server mengirim SISA DETIK (negatif = terlambat), bukan jam batas, supaya hitung
 * mundur tidak terpengaruh zona waktu server maupun jam di perangkat inspektor.
 */
const PENGINGAT_DETIK = 3 * 60 * 60; // sama dengan pengingat email: 3 jam sebelum batas

// 7500 -> "2 jam 5 menit" (singkat: "2j 5m"). Minimal 1 menit.
export function formatSisaWaktu(detik: number, singkat = false) {
  const menit = Math.max(1, Math.floor(Math.abs(detik) / 60));
  const jam = Math.floor(menit / 60);
  const sisa = menit % 60;
  return [jam && `${jam}${singkat ? "j" : " jam"}`, sisa && `${sisa}${singkat ? "m" : " menit"}`]
    .filter(Boolean).join(" ");
}

// Sisa detik saat ini dari nilai server yang diterima pada `diterimaPada` (ms); diperbarui tiap 30 detik.
function useSisaDetik(sisaAwal: number | null | undefined, diterimaPada: number) {
  const [sekarang, setSekarang] = useState(() => Date.now());
  const ada = sisaAwal !== null && sisaAwal !== undefined;
  useEffect(() => {
    if (!ada) return;
    setSekarang(Date.now());
    const t = setInterval(() => setSekarang(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [ada, diterimaPada]);
  return ada ? Number(sisaAwal) - Math.floor((sekarang - diterimaPada) / 1000) : null;
}

/** Hitung mundur di atas form inspeksi. Tidak tampil bila laporan sudah dikirim/terkunci. */
export function BannerBatasInspeksi({ inspectionId, terkunci }: { inspectionId: string | null; terkunci: boolean }) {
  const [data, setData] = useState<{ sisa: number | null; pada: number } | null>(null);

  useEffect(() => {
    setData(null);
    if (!inspectionId || terkunci) return;
    let batal = false;
    api.get(`/inspections/${inspectionId}/batas-waktu`)
      .then((r) => {
        if (batal || r.data?.status !== "in_progress") return;
        setData({ sisa: r.data.sisa_detik ?? null, pada: Date.now() });
      })
      .catch(() => { /* offline / gagal: banner tidak ditampilkan */ });
    return () => { batal = true; };
  }, [inspectionId, terkunci]);

  const sisa = useSisaDetik(data?.sisa, data?.pada ?? 0);
  if (!data || data.sisa === null || sisa === null || terkunci) return null;

  const batas = formatTanggalJam(new Date(data.pada + data.sisa * 1000));
  const terlambat = sisa <= 0;
  const mepet = !terlambat && sisa <= PENGINGAT_DETIK;

  return (
    <div className={cn(
      "mb-6 flex items-start gap-3 rounded-2xl border px-5 py-4 text-sm",
      terlambat ? "bg-red-50 border-red-200 text-red-800"
        : mepet ? "bg-amber-50 border-amber-300 text-amber-800"
        : "bg-blue-50 border-blue-200 text-blue-800"
    )}>
      {terlambat ? <AlertTriangle size={18} className="mt-0.5 shrink-0" /> : <Clock size={18} className="mt-0.5 shrink-0" />}
      <div>
        <p className="font-bold">
          {terlambat
            ? <>Batas waktu laporan terlewati {formatSisaWaktu(sisa)}</>
            : <>Sisa waktu mengirim laporan: {formatSisaWaktu(sisa)}</>}
        </p>
        <p className="mt-0.5 opacity-90">
          {terlambat
            ? <>Batas pengiriman {batas}. Laporan tetap bisa dikirim, tetapi ditandai terlambat dan admin diberi tahu.</>
            : <>Laporan wajib dikirim ke admin paling lambat {batas} (24 jam sejak inspeksi dimulai).</>}
        </p>
      </div>
    </div>
  );
}

/**
 * Keterangan singkat di daftar booking (inspektor & admin), dari kolom
 * `sisa_detik_laporan` dan `laporan_terlambat` milik GET /bookings.
 * Nilainya tetap seperti saat daftar dimuat (tidak berjalan).
 */
export function KeteranganBatasInspeksi({ b, className }: { b: any; className?: string }) {
  const sisa = b?.sisa_detik_laporan;
  if (b?.status === "in_progress" && sisa !== null && sisa !== undefined) {
    const n = Number(sisa);
    if (n <= 0) {
      return <span className={cn("text-[11px] font-bold text-red-600", className)}>Laporan terlambat {formatSisaWaktu(n, true)}</span>;
    }
    return (
      <span className={cn("text-[11px] font-semibold", n <= PENGINGAT_DETIK ? "text-amber-600" : "text-slate-500", className)}>
        Sisa waktu laporan {formatSisaWaktu(n, true)}
      </span>
    );
  }
  if (["pending_review", "completed"].includes(b?.status) && Number(b?.laporan_terlambat) === 1) {
    return <span className={cn("text-[11px] font-bold text-amber-700", className)}>Laporan dikirim terlambat</span>;
  }
  return null;
}

/**
 * Batas waktu penugasan (lihat backend/utils/penugasanOtomatis.js), dari kolom
 * `sisa_detik_tugas` (admin belum menugaskan) dan `sisa_detik_respons` (inspektor
 * belum menerima/menolak) milik GET /bookings. Batasnya 24 jam, atau lebih awal
 * bila jadwal sudah dekat. Nilainya tetap seperti saat data dimuat (tidak berjalan).
 *  - untuk="admin": "Ditugaskan otomatis dalam …" / "Dialihkan otomatis dalam …"
 *  - untuk="inspektor": "Terima atau tolak sebelum … (sisa …)"
 */
export function KeteranganBatasPenugasan({ b, untuk = "admin", className }: {
  b: any; untuk?: "admin" | "inspektor"; className?: string;
}) {
  const tugas = b?.sisa_detik_tugas;
  const respons = b?.sisa_detik_respons;
  const ada = (v: any) => v !== null && v !== undefined;
  const mepet = (n: number) => n <= PENGINGAT_DETIK;

  if (untuk === "inspektor") {
    if (!ada(respons)) return null;
    const n = Number(respons);
    if (n <= 0) {
      return <span className={cn("text-xs font-bold text-red-600", className)}>Batas respons terlewati — tugas akan dialihkan</span>;
    }
    const batas = formatTanggalJam(new Date(Date.now() + n * 1000), { short: true });
    return (
      <span className={cn("text-xs font-semibold", mepet(n) ? "text-amber-600" : "text-slate-500", className)}>
        Terima atau tolak sebelum {batas} (sisa {formatSisaWaktu(n, true)})
      </span>
    );
  }

  if (ada(tugas)) {
    const n = Number(tugas);
    if (n <= 0) {
      return <span className={cn("text-[11px] font-bold text-red-600", className)}>Lewat batas — belum ada inspektor tersedia</span>;
    }
    return (
      <span className={cn("text-[11px] font-semibold", mepet(n) ? "text-amber-600" : "text-slate-500", className)}>
        Ditugaskan otomatis dalam {formatSisaWaktu(n, true)}
      </span>
    );
  }
  if (ada(respons)) {
    const n = Number(respons);
    if (n <= 0) {
      return <span className={cn("text-[11px] font-bold text-red-600", className)}>Lewat batas respons — sedang dialihkan</span>;
    }
    return (
      <span className={cn("text-[11px] font-semibold", mepet(n) ? "text-amber-600" : "text-slate-500", className)}>
        Dialihkan otomatis dalam {formatSisaWaktu(n, true)}
      </span>
    );
  }
  return null;
}
