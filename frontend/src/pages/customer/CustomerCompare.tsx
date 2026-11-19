import CustomerLayout from "@/components/layout/CustomerLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import api from "@/lib/api";
import { GitCompare, Loader2, Trophy, CheckCircle2, Car, Bike } from "lucide-react";

const PARAM_ROWS: { key: string; label: string }[] = [
  { key: "mesin", label: "Mesin" },
  { key: "eksterior", label: "Eksterior" },
  { key: "interior", label: "Interior" },
  { key: "kelistrikan", label: "Kelistrikan" },
  { key: "kaki_kaki", label: "Kaki-kaki" },
  { key: "overall", label: "Overall Score" },
];

const rupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n || 0);

// Versi pendek untuk layar HP, mis. "Rp 150 jt" atau "Rp 1,2 M"
const rupiahSingkat = (n: number) => {
  const v = n || 0;
  const f = (x: number) => x.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  if (v >= 1e9) return `Rp ${f(v / 1e9)} M`;
  if (v >= 1e6) return `Rp ${f(v / 1e6)} jt`;
  return rupiah(v);
};

export default function CustomerCompare() {
  const [bookings, setBookings] = useState<any[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const res = await api.get("/bookings");
        // Hanya booking yang laporannya sudah diverifikasi dan dibayar, sama dengan
        // syarat untuk membuka laporan; booking selesai tanpa laporan tidak bisa dibandingkan.
        const list = (res.data || []).filter((b: any) =>
          b.status === "completed" && b.inspection_status === "completed" && b.payment_status === "paid");
        setBookings(list);
      } catch {
        toast.error("Gagal memuat daftar booking.");
      } finally {
        setLoading(false);
      }
    };
    fetchBookings();
  }, []);

  // Jenis kendaraan yang sedang dibandingkan (ditentukan oleh pilihan pertama).
  const jenisOf = (id: number) => bookings.find((b) => b.id === id)?.vehicle_type;
  const jenisTerpilih = selected.length > 0 ? jenisOf(selected[0]) : null;

  const toggle = (id: number) => {
    setResult(null);
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      // Mobil hanya dibandingkan dengan mobil, motor dengan motor:
      // item pemeriksaan dan skala harganya berbeda.
      if (prev.length > 0 && jenisOf(prev[0]) !== jenisOf(id)) {
        toast.warning("Hanya kendaraan sejenis yang bisa dibandingkan (mobil dengan mobil, motor dengan motor).");
        return prev;
      }
      if (prev.length >= 3) {
        toast.warning("Maksimal 3 kendaraan untuk dibandingkan.");
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleCompare = async () => {
    if (selected.length < 2) return toast.warning("Pilih minimal 2 kendaraan.");
    setComparing(true);
    try {
      // Ambil inspection id dari tiap booking terpilih.
      const ids: number[] = [];
      for (const bid of selected) {
        try {
          const r = await api.get(`/inspections/booking/${bid}`);
          if (r.data?.id) ids.push(r.data.id);
        } catch {
          /* lewati booking yang laporannya belum tersedia */
        }
      }
      if (ids.length < 2) {
        toast.error("Minimal 2 laporan inspeksi yang sudah selesai diperlukan.");
        return;
      }
      const res = await api.get(`/inspections/compare?ids=${ids.join(",")}`);
      setResult(res.data);
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal membandingkan kendaraan.");
    } finally {
      setComparing(false);
    }
  };

  const scoreColor = (v: number | null) => {
    if (v == null) return "text-slate-300";
    if (v >= 75) return "text-emerald-600";
    if (v >= 50) return "text-amber-600";
    return "text-red-600";
  };

  return (
    <CustomerLayout>
      <PageHeader
        title="Bandingkan Kendaraan"
        subtitle="Pilih 2–3 hasil inspeksi untuk dibandingkan dan dapatkan rekomendasi."
        icon={GitCompare}
      />

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-blue-500" size={32} /></div>
      ) : bookings.length < 2 ? (
        <div className="bg-white rounded-2xl border p-12 text-center">
          <Car size={40} className="mx-auto text-slate-300 mb-3" />
          <h3 className="font-bold text-slate-700">Belum cukup data untuk dibandingkan</h3>
          <p className="text-sm text-slate-400 mt-1">Anda memerlukan minimal 2 inspeksi yang sudah selesai.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Pemilihan kendaraan, dikelompokkan per jenis */}
          {(["mobil", "motor"] as const).filter((j) => bookings.some((b) => b.vehicle_type === j)).map((jenis) => (
          <div key={jenis} className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-400">
              {jenis === "mobil" ? <Car size={14} /> : <Bike size={14} />} {jenis === "mobil" ? "Mobil" : "Motor"}
              {jenisTerpilih && jenisTerpilih !== jenis && (
                <span className="normal-case tracking-normal font-medium text-slate-400">— tidak bisa dibandingkan dengan {jenisTerpilih}</span>
              )}
            </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {bookings.filter((b) => b.vehicle_type === jenis).map((b) => {
              const active = selected.includes(b.id);
              const lainJenis = !!jenisTerpilih && jenisTerpilih !== jenis;
              return (
                <button
                  key={b.id}
                  onClick={() => toggle(b.id)}
                  aria-disabled={lainJenis}
                  className={`text-left p-4 rounded-2xl border-2 transition-all ${active ? "border-blue-500 bg-blue-50/50" : "border-slate-200 bg-white hover:border-slate-300"} ${lainJenis ? "opacity-40 cursor-not-allowed hover:border-slate-200" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{b.booking_number}</span>
                    {active && <CheckCircle2 size={18} className="text-blue-600" />}
                  </div>
                  <p className="font-black text-slate-900 mt-1">
                    {b.report_brand
                      ? `${b.report_brand} ${b.report_model || ''} ${b.report_variant || ''}`.replace(/\s+/g, ' ').trim()
                      : `${b.brand_name || b.category_name || 'Kendaraan'} ${b.model_name || ''}`.trim()}
                  </p>
                  <p className="text-sm text-slate-500">{[b.report_year || b.car_year, b.car_color].filter(Boolean).join(' • ') || b.category_name || '-'}</p>
                </button>
              );
            })}
          </div>
          </div>
          ))}

          <div className="flex items-center gap-3">
            <Button onClick={handleCompare} disabled={comparing || selected.length < 2} className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 rounded-xl px-8">
              {comparing ? <Loader2 className="animate-spin mr-2" size={16} /> : <GitCompare size={16} className="mr-2" />}
              Bandingkan ({selected.length})
            </Button>
            {selected.length > 0 && (
              <button onClick={() => { setSelected([]); setResult(null); }} className="text-sm text-slate-400 hover:text-slate-600">Reset pilihan</button>
            )}
          </div>

          {/* Hasil perbandingan */}
          {result && (
            <div className="space-y-6">
              {/* Rekomendasi */}
              <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-3xl p-6 text-white">
                <div className="flex items-center gap-2 text-blue-100 text-xs font-bold uppercase tracking-widest">
                  <Trophy size={16} /> Rekomendasi
                </div>
                <h3 className="text-2xl font-black mt-1">{result.recommendation.recommended_vehicle}</h3>
                <p className="text-blue-100 text-sm mt-1">Skor tertinggi: {result.recommendation.highest_score}/100</p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {result.recommendation.reasons.map((r: string, i: number) => (
                    <span key={i} className="text-xs font-medium bg-white/15 px-3 py-1 rounded-full">{r}</span>
                  ))}
                </div>
              </div>

              {/* Tabel perbandingan */}
              {/* Di HP padding diperkecil dan harga disingkat agar 3 kendaraan muat tanpa geser;
                  kolom Parameter lengket sebagai cadangan bila layar lebih sempit lagi. */}
              <div className="bg-white rounded-3xl border border-slate-100 overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-[10px] sm:text-xs uppercase">
                      <th className="sticky left-0 z-10 bg-slate-50 text-left font-bold px-3 sm:px-5 py-3">Parameter</th>
                      {result.results.map((r: any) => (
                        <th key={r.id} className={`text-center font-bold px-2 sm:px-5 py-3 leading-snug ${r.id === result.recommendation.recommended_id ? "text-blue-600" : ""}`}>
                          {r.vehicle}
                          {r.id === result.recommendation.recommended_id && <Trophy size={12} className="inline ml-1" />}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PARAM_ROWS.map((row) => (
                      <tr key={row.key} className="border-t border-slate-50">
                        <td className="sticky left-0 z-10 bg-white px-3 sm:px-5 py-3 font-bold text-slate-700">{row.label}</td>
                        {result.results.map((r: any) => (
                          <td key={r.id} className={`px-2 sm:px-5 py-3 text-center text-sm font-black ${scoreColor(r.scores[row.key])}`}>
                            {r.scores[row.key] == null ? "–" : `${r.scores[row.key]}`}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="border-t-2 border-slate-100 bg-blue-50/40">
                      <td className="sticky left-0 z-10 bg-[#f5f8ff] px-3 sm:px-5 py-3 font-black text-slate-900">Skor Gabungan</td>
                      {result.results.map((r: any) => (
                        <td key={r.id} className="px-2 sm:px-5 py-3 text-center text-sm font-black text-blue-600">{r.composite}</td>
                      ))}
                    </tr>
                    <tr className="border-t border-slate-50">
                      <td className="sticky left-0 z-10 bg-white px-3 sm:px-5 py-3 font-bold text-slate-700">Estimasi Harga</td>
                      {result.results.map((r: any) => (
                        <td key={r.id} className="px-2 sm:px-5 py-3 text-center text-slate-600 font-medium whitespace-nowrap">
                          <span className="sm:hidden">{rupiahSingkat(r.estimated_price)}</span>
                          <span className="hidden sm:inline">{rupiah(r.estimated_price)}</span>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-400">Angka adalah skor 0–100 (semakin tinggi semakin baik). Kelistrikan & kaki-kaki diturunkan dari item pemeriksaan terkait.</p>
            </div>
          )}
        </div>
      )}
    </CustomerLayout>
  );
}
