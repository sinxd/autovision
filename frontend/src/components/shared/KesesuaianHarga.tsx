import { Scale, CheckCircle2, AlertTriangle, TrendingUp, TrendingDown } from "lucide-react";

// Penilaian kesesuaian harga pada laporan inspeksi (customer & admin).
// Data: cuplikan rekomendasi pada inspeksi (price_reco_*) dan harga yang
// ditawarkan penjual pada booking (asking_price). Lihat backend utils/rekomendasiHarga.js.

const rupiah = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);

type Penyesuaian = { faktor: string; persen?: number; nominal?: number };
type Rekomendasi = {
    ada: boolean; alasan?: string; min?: number; max?: number;
    dasar_min?: number; dasar_max?: number; sumber?: string | null; keterangan?: string | null;
    penyesuaian?: Penyesuaian[];
};

export function bacaRekomendasi(v: any): Rekomendasi | null {
    if (!v) return null;
    if (typeof v === "object") return v as Rekomendasi;
    try { return JSON.parse(v); } catch { return null; }
}

export function vonisHarga(harga: number, min?: number, max?: number) {
    if (!harga || min == null || max == null) return null;
    if (harga < min) return "di_bawah" as const;
    if (harga > max) return "di_atas" as const;
    return "wajar" as const;
}

const VONIS = {
    wajar: {
        label: "Wajar", Ikon: CheckCircle2, kelas: "bg-green-50 border-green-200 text-green-700",
        ket: "Harga penawaran berada di dalam kisaran rekomendasi.",
    },
    di_atas: {
        label: "Di atas pasar", Ikon: TrendingUp, kelas: "bg-amber-50 border-amber-200 text-amber-700",
        ket: "Harga penawaran lebih tinggi dari kisaran rekomendasi. Selisihnya dapat dijadikan bahan negosiasi.",
    },
    di_bawah: {
        label: "Di bawah pasar", Ikon: TrendingDown, kelas: "bg-red-50 border-red-200 text-red-700",
        ket: "Harga penawaran lebih rendah dari kisaran rekomendasi. Periksa kembali kelengkapan dokumen dan riwayat kendaraan sebelum membeli.",
    },
};

export function KesesuaianHarga({ inspection, booking }: { inspection: any; booking: any }) {
    const r = bacaRekomendasi(inspection?.price_reco_detail);
    if (!r) return null; // laporan lama tanpa rekomendasi harga
    const harga = Number(booking?.asking_price) || 0;

    return (
        <div className="space-y-4">
            <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 mt-10">
                <Scale className="text-blue-600" size={24} /> Penilaian Kesesuaian Harga
            </h3>
            {!r.ada ? (
                <div className="bg-slate-50 p-6 rounded-[32px] border border-slate-100 text-sm text-slate-500">
                    Rekomendasi harga belum tersedia: {r.alasan}
                </div>
            ) : (
                <div className="bg-white p-6 sm:p-8 rounded-[40px] border border-slate-100 shadow-sm space-y-5">
                    <div className="grid gap-3">
                        <div className="rounded-3xl bg-blue-50 border border-blue-100 p-5">
                            <p className="text-[11px] uppercase tracking-widest font-bold text-blue-600">Rekomendasi Harga</p>
                            <p className="text-xl font-black text-slate-900 mt-1">{rupiah(r.min!)} – {rupiah(r.max!)}</p>
                        </div>
                        <div className="rounded-3xl bg-slate-50 border border-slate-100 p-5">
                            <p className="text-[11px] uppercase tracking-widest font-bold text-slate-500">Harga Penawaran Penjual</p>
                            <p className="text-xl font-black text-slate-900 mt-1">{harga ? rupiah(harga) : "Tidak diisi"}</p>
                        </div>
                    </div>
                    {(() => {
                        const v = vonisHarga(harga, r.min, r.max);
                        if (!v) {
                            return (
                                <p className="text-xs text-slate-500 flex items-start gap-2">
                                    <AlertTriangle size={14} className="shrink-0 mt-0.5 text-slate-400" />
                                    Harga penawaran penjual tidak diisi saat pemesanan, sehingga kesesuaiannya tidak dapat dinilai.
                                </p>
                            );
                        }
                        const { label, Ikon, kelas, ket } = VONIS[v];
                        return (
                            <div className={`flex items-start gap-3 rounded-2xl border p-4 ${kelas}`}>
                                <Ikon size={20} className="shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-black">{label}</p>
                                    <p className="text-sm leading-relaxed">{ket}</p>
                                </div>
                            </div>
                        );
                    })()}
                    <div className="text-sm text-slate-600 space-y-1.5">
                        <p>
                            Kisaran harga pasar: <b>{rupiah(r.dasar_min!)} – {rupiah(r.dasar_max!)}</b>
                            {r.sumber && <span className="text-slate-400"> (sumber: {r.sumber})</span>}
                        </p>
                        {(r.penyesuaian || []).length > 0 && (
                            <ul className="space-y-1">
                                {r.penyesuaian!.map((p, i) => (
                                    <li key={i} className="flex justify-between gap-4 border-b border-dashed border-slate-200 pb-1">
                                        <span>{p.faktor}</span>
                                        <span className="font-bold text-slate-800 whitespace-nowrap">
                                            {p.persen != null ? `${p.persen}%` : `− ${rupiah(Math.abs(p.nominal || 0))}`}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {r.keterangan && <p className="text-xs text-slate-500">Penentu harga: {r.keterangan}</p>}
                        <p className="text-[11px] text-slate-400">Rekomendasi bersifat acuan untuk negosiasi, bukan harga pasti.</p>
                    </div>
                </div>
            )}
        </div>
    );
}
