import { useEffect, useState } from "react";
import { Loader2, Scale, Info } from "lucide-react";
import api from "@/lib/api";

// Pratinjau rekomendasi harga untuk inspektor di form inspeksi: kisaran harga
// pasar dari master harga (admin) yang disesuaikan dengan isian form saat ini.
// Nilai akhir tetap ditentukan inspektor (lihat backend utils/rekomendasiHarga.js).

const rupiah = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);

type Props = {
    data: {
        car_model_id?: number | string | null; year?: number | string | null;
        odometer?: number | string | null; odometer_unit?: string; vehicle_type?: string;
        overall_score?: string; tax_valid_until?: string | null;
        repair_items?: { part: string; cost: number | string }[];
    };
    onPakai: (nilai: number) => void;
};

export default function RekomendasiHarga({ data, onPakai }: Props) {
    const [hasil, setHasil] = useState<any>(null);
    const [memuat, setMemuat] = useState(false);
    const kunci = JSON.stringify(data);

    useEffect(() => {
        if (!data.car_model_id || !data.year) { setHasil(null); return; }
        let batal = false;
        const t = setTimeout(async () => {
            setMemuat(true);
            try {
                const r = await api.post("/master/harga/rekomendasi", {
                    ...data,
                    repair_items: (data.repair_items || []).map((x) => ({ cost: Number(x.cost) || 0 })),
                });
                if (!batal) setHasil(r.data);
            } catch {
                if (!batal) setHasil(null);
            } finally {
                if (!batal) setMemuat(false);
            }
        }, 600);
        return () => { batal = true; clearTimeout(t); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kunci]);

    return (
        <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 space-y-2">
            <p className="text-[11px] font-black uppercase tracking-widest text-blue-700 flex items-center gap-1.5">
                <Scale size={14} /> Rekomendasi harga sistem
                {memuat && <Loader2 size={12} className="animate-spin" />}
            </p>
            {!data.car_model_id || !data.year ? (
                <p className="text-[12px] text-slate-600">Pilih model dan isi tahun kendaraan pada tab Identitas untuk melihat rekomendasi.</p>
            ) : hasil && !hasil.ada ? (
                <p className="text-[12px] text-slate-600 flex gap-1.5">
                    <Info size={14} className="shrink-0 mt-0.5" />
                    {hasil.alasan} Isi estimasi berdasarkan pengecekan harga pasaran (mis. OLX atau Mobil123).
                </p>
            ) : hasil?.ada ? (
                <>
                    <p className="text-lg font-black text-slate-900">{rupiah(hasil.min)} – {rupiah(hasil.max)}</p>
                    <p className="text-[11px] text-slate-500">
                        Harga pasar {rupiah(hasil.dasar_min)} – {rupiah(hasil.dasar_max)}
                        {(hasil.penyesuaian || []).map((p: any) =>
                            `, ${p.faktor} ${p.persen != null ? `${p.persen}%` : `−${rupiah(Math.abs(p.nominal))}`}`).join("")}
                    </p>
                    <button
                        type="button"
                        onClick={() => onPakai(Math.round((hasil.min + hasil.max) / 2 / 10000) * 10000)}
                        className="text-[12px] font-bold text-blue-700 underline underline-offset-2"
                    >
                        Pakai nilai tengah ({rupiah(Math.round((hasil.min + hasil.max) / 2 / 10000) * 10000)})
                    </button>
                    <p className="text-[11px] text-slate-400">Rekomendasi diperbarui otomatis saat isian form berubah dan disimpan ke laporan ketika laporan dikirim.</p>
                </>
            ) : null}
        </div>
    );
}
