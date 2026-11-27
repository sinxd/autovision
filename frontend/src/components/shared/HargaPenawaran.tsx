import { useState } from "react";
import { Loader2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RupiahInput } from "@/components/shared/RupiahInput";
import api from "@/lib/api";
import { toast } from "sonner";

// Harga yang ditawarkan penjual (opsional) pada detail booking customer.
// Dipakai laporan inspeksi untuk menilai kesesuaian harga; dapat diubah
// sampai laporan terbit.

const rupiah = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);

export function HargaPenawaran({ bookingId, nilai, bisaUbah, onTersimpan }: {
    bookingId: number | string; nilai: number | null; bisaUbah: boolean; onTersimpan: (n: number | null) => void;
}) {
    const [ubah, setUbah] = useState(false);
    const [isi, setIsi] = useState<number>(Number(nilai) || 0);
    const [simpan, setSimpan] = useState(false);

    const kirim = async () => {
        setSimpan(true);
        try {
            const r = await api.put(`/bookings/${bookingId}/harga-penawaran`, { asking_price: isi || null });
            toast.success(r.data?.message || "Harga penawaran disimpan.");
            onTersimpan(r.data?.asking_price ?? null);
            setUbah(false);
        } catch (e: any) {
            toast.error(e.response?.data?.message || "Gagal menyimpan harga penawaran.");
        } finally {
            setSimpan(false);
        }
    };

    return (
        <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50 p-4 space-y-2">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                <Tag size={12} /> Harga yang ditawarkan penjual
            </p>
            {ubah ? (
                <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1">
                        <RupiahInput value={isi} onValueChange={setIsi} placeholder="Mis. Rp 135.000.000" className="bg-white" />
                    </div>
                    <div className="flex gap-2">
                        <Button onClick={kirim} disabled={simpan}>{simpan && <Loader2 size={14} className="mr-1 animate-spin" />}Simpan</Button>
                        <Button variant="outline" onClick={() => { setIsi(Number(nilai) || 0); setUbah(false); }}>Batal</Button>
                    </div>
                </div>
            ) : (
                <div className="flex items-center justify-between gap-3">
                    <p className="font-bold text-slate-900">{nilai ? rupiah(nilai) : "Belum diisi"}</p>
                    {bisaUbah && (
                        <Button variant="outline" size="sm" onClick={() => setUbah(true)}>{nilai ? "Ubah" : "Isi harga"}</Button>
                    )}
                </div>
            )}
            <p className="text-[11px] text-slate-500">
                Laporan inspeksi menilai apakah harga ini wajar dibandingkan rekomendasi harga berdasarkan kondisi kendaraan.
            </p>
        </div>
    );
}
