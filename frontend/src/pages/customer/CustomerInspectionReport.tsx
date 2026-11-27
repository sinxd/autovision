import React, { useState, useEffect, useMemo } from "react";
import CustomerLayout from "@/components/layout/CustomerLayout";
import AdminLayout from "@/components/layout/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { 
    ChevronLeft, Camera, CheckCircle2, 
    ShieldCheck, Info, FileText, Download,
    Award, Star, Activity, Settings, Loader2, Wrench, MapPin, Phone, TrendingUp, AlertTriangle, Car, Maximize2, Play,
    Images, Video as IkonVideo, XCircle, Clock
} from "lucide-react";
import { useParams, Link, useNavigate } from "react-router-dom";
import api, { getFileUrl } from "@/lib/api";
import { formatTanggal, formatTanggalJam } from "@/lib/utils";
import { MediaLightbox, MediaThumb } from "@/components/shared/MediaLightbox";
import { kumpulkanMediaInspeksi, kelompokkanMedia } from "@/lib/mediaInspeksi";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { KesesuaianHarga } from "@/components/shared/KesesuaianHarga";
import { toast } from "sonner";

// Status kondisi titik pada diagram body
const POINT_STATUS_HEX: Record<string, string> = {
  normal: "#10b981", scratch: "#3b82f6", dent: "#f59e0b", repaint: "#8b5cf6", accident: "#ef4444",
};
const POINT_STATUS_STYLE: Record<string, string> = {
  normal: "text-emerald-600 bg-emerald-50 border-emerald-100",
  scratch: "text-blue-600 bg-blue-50 border-blue-100",
  dent: "text-amber-600 bg-amber-50 border-amber-100",
  repaint: "text-violet-600 bg-violet-50 border-violet-100",
  rust: "text-orange-600 bg-orange-50 border-orange-100",
  crack: "text-pink-600 bg-pink-50 border-pink-100",
  filler: "text-teal-600 bg-teal-50 border-teal-100",
  accident: "text-red-600 bg-red-50 border-red-100",
};
const POINT_STATUS_LABEL: Record<string, string> = {
  normal: "Normal", scratch: "Baret", dent: "Penyok", repaint: "Cat Ulang", rust: "Karat", crack: "Retak", filler: "Dempul", accident: "Bekas Tabrakan",
};

function capWords(s: any): string {
    return String(s || '').split(/[\s_-]+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
function bodyTypeFromCat(n: string): string {
    n = (n || '').toLowerCase();
    if (n.includes('sedan')) return 'sedan';
    if (n.includes('suv')) return 'suv';
    if (n.includes('mpv') || n.includes('van') || n.includes('besar')) return 'mpv';
    if (n.includes('lcgc') || n.includes('city') || n.includes('kecil')) return 'lcgc';
    if (n.includes('komersial') || n.includes('niaga') || n.includes('pick')) return 'komersial';
    if (n.includes('premium') || n.includes('luxury') || n.includes('mewah')) return 'premium';
    return '';
}
function motorTypeFromCat(n: string): string {
    n = (n || '').toLowerCase();
    if (n.includes('matic') || n.includes('matik') || n.includes('skutik') || n.includes('scooter')) return 'matic';
    if (n.includes('bebek') || n.includes('underbone') || n.includes('cub')) return 'bebek';
    if (n.includes('trail') || n.includes('adventure') || n.includes('cross')) return 'trail';
    if (n.includes('sport') || n.includes('kopling') || n.includes('manual')) return 'sport';
    return '';
}

const ReportItem = ({ label, status, note, images, video, onOpenMedia }: any) => {
    const getStatusColor = (s: string) => {
        switch(s) {
            case 'baik': return 'text-green-600 bg-green-50 border-green-100';
            case 'cukup': return 'text-blue-600 bg-blue-50 border-blue-100';
            case 'kurang': return 'text-yellow-600 bg-yellow-50 border-yellow-100';
            case 'rusak': return 'text-red-600 bg-red-50 border-red-100';
            case 'tidak_diperiksa': return 'text-amber-800 bg-amber-50 border-amber-200';
            default: return 'text-slate-500 bg-slate-50';
        }
    };

    return (
        <div className="p-6 rounded-3xl border bg-white space-y-4">
            <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-800">{label}</h4>
                <Badge className={getStatusColor(status) + " border px-3 py-1 uppercase text-[10px] font-black"}>
                    {status === 'na' ? 'N/A' : status === 'tidak_diperiksa' ? 'Tidak diperiksa' : status}
                </Badge>
            </div>
            {note && (status === 'tidak_diperiksa'
                ? <p className="text-sm text-amber-800 bg-amber-50 p-3 rounded-xl"><b>Alasan tidak diperiksa:</b> {note}</p>
                : <p className="text-sm text-slate-500 italic bg-slate-50 p-3 rounded-xl">"{note}"</p>)}
            {images && images.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                    {images.map((img: any, i: number) => {
                        const url = typeof img === 'string' ? img : (img?.url || '');
                        const caption = typeof img === 'string' ? '' : (img?.caption || '');
                        return (
                            <div key={i} className="space-y-1">
                                <button
                                    type="button"
                                    onClick={() => onOpenMedia?.({ type: 'image', src: getFileUrl(url), caption: caption || label })}
                                    className="group relative w-full aspect-square rounded-xl overflow-hidden border block"
                                >
                                    <img src={getFileUrl(url)} className="w-full h-full object-cover transition-transform group-hover:scale-105" alt={caption || "Inspection"} />
                                    <span className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                                        <Maximize2 size={18} className="text-white opacity-0 group-hover:opacity-100 drop-shadow" />
                                    </span>
                                </button>
                                {caption && <p className="text-[10px] text-slate-500 leading-tight text-center line-clamp-2">{caption}</p>}
                            </div>
                        );
                    })}
                </div>
            )}
            {video && (
                <button
                    type="button"
                    onClick={() => onOpenMedia?.({ type: 'video', src: getFileUrl(video), caption: `Video — ${label}` })}
                    className="group relative w-full rounded-xl overflow-hidden border bg-black block"
                >
                    <video src={`${getFileUrl(video)}#t=0.1`} preload="metadata" muted playsInline className="w-full max-h-56 object-contain pointer-events-none" />
                    <span className="absolute inset-0 bg-black/30 group-hover:bg-black/40 transition-colors flex items-center justify-center gap-2">
                        <span className="w-14 h-14 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
                            <Play size={24} className="text-blue-600 ml-1" fill="currentColor" />
                        </span>
                    </span>
                    <span className="absolute bottom-2 left-3 text-[11px] font-bold text-white drop-shadow">Ketuk untuk memutar</span>
                </button>
            )}
        </div>
    );
};

// Halaman hasil inspeksi lengkap. Dipakai customer (/customer/booking/:bookingId/report)
// dan admin (/admin/bookings/:bookingId/report). Untuk admin ditambah status verifikasi
// serta tombol Setujui / Kembalikan untuk Revisi, sehingga admin memeriksa foto & video
// sebelum laporan dikirim ke customer.
export default function CustomerInspectionReport({ peran = 'customer' }: { peran?: 'customer' | 'admin' }) {
    const { bookingId } = useParams();
    const navigate = useNavigate();
    const isAdmin = peran === 'admin';
    const Layout = isAdmin ? AdminLayout : CustomerLayout;
    const linkKembali = isAdmin ? `/admin/bookings/${bookingId}` : `/customer/booking/${bookingId}`;
    const rupiah = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);

    // Mencocokkan bengkel dengan temuan inspeksi.
    // Memakai pemetaan kata kunci per ITEM pemeriksaan (bukan sekadar skor
    // kategori), sama persis dengan yang dipakai pada halaman inspektor, agar
    // hasil di kedua sisi tidak berbeda.
    const PETA_KEAHLIAN: { spesialisasi: string; kata: RegExp }[] = [
        { spesialisasi: 'Kelistrikan',
          kata: /aki|kelistrikan|lampu|klakson|power window|central lock|speedometer|mid|audio|sensor|inverter|baterai|kabel|solenoid|eps|starter|pengapian|busi|koil/i },
        { spesialisasi: 'AC',
          kata: /\bac\b|kisi ac|pendingin kabin|blower/i },
        { spesialisasi: 'Body Repair',
          kata: /cat|panel bodi|pintu|kaca|spion|bumper|atap|roof|karat|bodi|banjir|tabrak/i },
        { spesialisasi: 'Kaki-kaki',
          kata: /rem|kampas|suspensi|shock|ban|velg|tie rod|ball joint|stabilizer|komstir|bearing|kemudi|steering|kolong/i },
        { spesialisasi: 'Mesin',
          kata: /mesin|oli|radiator|thermostat|pompa|transmisi|kopling|cvt|knalpot|emisi|gas buang|filter udara|injeksi|turbo|rantai|v-belt|gigi/i },
    ];

    const analyzeWorkshops = (list: any[], insp: any) => {
        if (!insp) return list.map((w) => ({ ...w, _reason: "", _priority: 2 }));

        // Kumpulkan item pemeriksaan yang berstatus kurang atau rusak.
        const bermasalah: string[] = [];
        ['exterior_checklist', 'interior_checklist', 'engine_checklist', 'kakikaki_checklist'].forEach((k) => {
            (insp[k] || []).forEach((it: any) => {
                if (it?.status === 'kurang' || it?.status === 'rusak') bermasalah.push(String(it.label || ''));
            });
        });

        // Bidang keahlian yang dibutuhkan beserta contoh temuannya.
        const dibutuhkan = new Map<string, string[]>();
        PETA_KEAHLIAN.forEach((p) => {
            const cocok = bermasalah.filter((l) => p.kata.test(l));
            if (cocok.length > 0) dibutuhkan.set(p.spesialisasi, cocok);
        });

        return list.map((w) => {
            const spec = String(w.specialization || '');
            let bidangCocok: string | null = null;
            for (const [spes] of dibutuhkan) {
                if (spec.toLowerCase().includes(spes.toLowerCase())) { bidangCocok = spes; break; }
            }

            let reason = '';
            let priority = 3;
            if (bidangCocok) {
                const contoh = (dibutuhkan.get(bidangCocok) || []).slice(0, 2).join(', ');
                reason = `Sesuai temuan pada ${contoh}`;
                priority = 1;
            } else if (/umum/i.test(spec)) {
                reason = 'Servis umum dan perawatan menyeluruh';
                priority = 2;
            } else {
                reason = spec ? `Spesialis ${spec}` : 'Bengkel umum';
                priority = 3;
            }
            return { ...w, _reason: reason, _priority: priority };
        // Diurutkan menurut kesesuaian keahlian, lalu nama. Penilaian bintang
        // tidak dipakai karena nilainya diisi manual, bukan berasal dari pengguna.
        }).sort((a, b) => a._priority - b._priority || String(a.name).localeCompare(String(b.name)));
    };

    const [inspection, setInspection] = useState<any>(null);
    const [booking, setBooking] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [isDownloading, setIsDownloading] = useState(false);
    const [workshops, setWorkshops] = useState<any[]>([]);
    const [diagramSettings, setDiagramSettings] = useState<Record<string, string>>({});
    const [blockedMsg, setBlockedMsg] = useState<string>("");
    const [payRequired, setPayRequired] = useState<boolean>(false);
    const [bodyView, setBodyView] = useState<string>('atas');
    const [tab, setTab] = useState<string>('overview');

    // Seluruh foto & video laporan, untuk tab "Foto & Video" dan pratinjau layar penuh.
    const semuaMedia = useMemo(
        () => kumpulkanMediaInspeksi(inspection, booking?.vehicle_type === 'motor'),
        [inspection, booking]
    );
    const [mediaIdx, setMediaIdx] = useState<number | null>(null);
    const openMedia = (m: { type: 'image' | 'video'; src: string; caption?: string }) => {
        const i = semuaMedia.findIndex((x) => x.type === m.type && x.src === m.src);
        if (i >= 0) setMediaIdx(i);
    };

    // Verifikasi oleh admin
    const [prosesVerifikasi, setProsesVerifikasi] = useState(false);
    const [dialogRevisi, setDialogRevisi] = useState(false);
    const [alasanRevisi, setAlasanRevisi] = useState('');

    const [muatUlang, setMuatUlang] = useState(0);
    useEffect(() => {
        const fetchData = async () => {
            try {
                const [insRes, bookRes] = await Promise.all([
                    api.get(`/inspections/booking/${bookingId}`),
                    api.get(`/bookings/${bookingId}`)
                ]);
                
                // Safe parse JSON fields
                const safeParse = (val: any) => {
                    if (!val) return [];
                    if (typeof val === 'string') {
                        try { return JSON.parse(val); } catch(e) { return []; }
                    }
                    return val;
                };

                const data = insRes.data;
                setInspection({
                    ...data,
                    exterior_checklist: safeParse(data.exterior_checklist),
                    interior_checklist: safeParse(data.interior_checklist),
                    engine_checklist: safeParse(data.engine_checklist),
                    kakikaki_checklist: safeParse(data.kakikaki_checklist),
                    body_diagram: safeParse(data.body_diagram),
                    recommended_workshops: safeParse(data.recommended_workshops),
                });
                setBooking(bookRes.data);

                // Ambil rekomendasi bengkel sesuai kota & jenis kendaraan
                try {
                    const b = bookRes.data;
                    const params: string[] = [];
                    if (b?.city_id) params.push(`city_id=${b.city_id}`);
                    if (b?.vehicle_type) params.push(`vehicle_type=${b.vehicle_type}`);
                    const wsRes = await api.get(`/master/workshops${params.length ? '?' + params.join('&') : ''}`);
                    setWorkshops(wsRes.data || []);
                } catch (e) {
                    // bengkel opsional, abaikan bila gagal
                }

                // (#10) Gambar diagram bodi dari pengaturan admin
                try {
                    const setRes = await api.get('/master/settings');
                    setDiagramSettings(setRes.data || {});
                } catch { /* pakai bawaan */ }
            } catch (error: any) {
                console.error("Failed to fetch inspection report", error);
                // 402 = belum bayar; 403 = menunggu verifikasi admin
                if (error.response?.status === 402) {
                    setPayRequired(true);
                    setBlockedMsg(error.response?.data?.message || "Selesaikan pembayaran untuk membuka hasil inspeksi.");
                } else if (error.response?.status === 403) {
                    setBlockedMsg(error.response?.data?.message || "Laporan masih menunggu verifikasi admin.");
                }
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [bookingId, muatUlang]);

    const setujui = async () => {
        if (!inspection?.id) return;
        setProsesVerifikasi(true);
        try {
            await api.post(`/inspections/${inspection.id}/verify`);
            toast.success('Hasil inspeksi disetujui dan dikirim ke customer.');
            setMuatUlang((x) => x + 1);
        } catch (e: any) {
            toast.error(e.response?.data?.message || 'Gagal memverifikasi.');
        } finally {
            setProsesVerifikasi(false);
        }
    };

    const kembalikanRevisi = async () => {
        if (!inspection?.id) return;
        if (!alasanRevisi.trim()) { toast.warning('Isi catatan revisi untuk inspektor.'); return; }
        setProsesVerifikasi(true);
        try {
            await api.post(`/inspections/${inspection.id}/reject`, { reason: alasanRevisi.trim() });
            toast.success('Hasil dikembalikan ke inspektor untuk revisi.');
            setDialogRevisi(false);
            navigate(`/admin/bookings/${bookingId}`);
        } catch (e: any) {
            toast.error(e.response?.data?.message || 'Gagal mengembalikan hasil.');
        } finally {
            setProsesVerifikasi(false);
        }
    };

    if (loading) return <div className="h-screen flex items-center justify-center">Loading Report...</div>;
    if (!inspection && isAdmin) return (
        <AdminLayout>
            <div className="max-w-lg mx-auto mt-20 text-center px-6">
                <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 bg-slate-100 text-slate-500">
                    <FileText size={40} />
                </div>
                <h2 className="text-2xl font-black text-slate-900 mb-3">Hasil Inspeksi Belum Ada</h2>
                <p className="text-slate-500 leading-relaxed mb-8">Inspektor belum memulai atau belum menyimpan hasil inspeksi untuk booking ini.</p>
                <Link to={linkKembali}><Button variant="outline" className="rounded-xl">Kembali ke Detail Booking</Button></Link>
            </div>
        </AdminLayout>
    );
    if (!inspection) return (
        <CustomerLayout>
            <div className="max-w-lg mx-auto mt-20 text-center px-6">
                <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 ${payRequired ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'}`}>
                    <ShieldCheck size={40} />
                </div>
                <h2 className="text-2xl font-black text-slate-900 mb-3">
                    {payRequired ? "Pembayaran Diperlukan" : blockedMsg ? "Menunggu Verifikasi" : "Laporan Belum Tersedia"}
                </h2>
                <p className="text-slate-500 leading-relaxed mb-8">
                    {payRequired
                        ? "Hasil inspeksi kendaraan Anda sudah siap. Selesaikan pembayaran terlebih dahulu untuk membuka dan mengunduh laporan lengkap."
                        : blockedMsg
                        ? "Hasil inspeksi kendaraan Anda sudah selesai dikerjakan inspektor dan sedang diperiksa (diverifikasi) oleh admin. Laporan akan tersedia segera setelah disetujui. Anda akan menerima notifikasi."
                        : "Laporan inspeksi untuk pesanan ini belum tersedia."}
                </p>
                <Link to={payRequired ? `/customer/booking/${bookingId}` : "/customer/booking"}>
                    <Button className={payRequired ? "rounded-xl bg-blue-600 hover:bg-blue-700" : "rounded-xl"} variant={payRequired ? "default" : "outline"}>
                        {payRequired ? "Lanjut ke Pembayaran" : "Kembali ke Booking Saya"}
                    </Button>
                </Link>
            </div>
        </CustomerLayout>
    );

    const handleDownloadPDF = async () => {
        if (!inspection?.id) return;
        setIsDownloading(true);
        try {
            const response = await api.get(`/inspections/${inspection.id}/pdf`, {
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `Laporan-Inspeksi-${inspection.inspection_number}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success("PDF berhasil diunduh!");
        } catch (error) {
            toast.error("Gagal mengunduh PDF. Coba lagi.");
        } finally {
            setIsDownloading(false);
        }
    };

    const getGradeColor = (grade: string) => {
        switch(grade) {
            case 'A': return 'text-green-600 bg-green-50';
            case 'B': return 'text-blue-600 bg-blue-50';
            case 'C': return 'text-yellow-600 bg-yellow-50';
            case 'D': return 'text-orange-600 bg-orange-50';
            case 'E': return 'text-red-600 bg-red-50';
            default: return 'text-slate-500';
        }
    };

    const jmlFoto = semuaMedia.filter((m) => m.type === 'image').length;
    const jmlVideo = semuaMedia.filter((m) => m.type === 'video').length;
    const bukaTabMedia = () => {
        setTab('media');
        document.getElementById('tab-laporan')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    return (
        <Layout>
            <div className="max-w-5xl mx-auto pb-20">
                <Link to={linkKembali} className="flex items-center text-slate-500 hover:text-blue-600 font-bold text-xs uppercase tracking-widest mb-6 group">
                    <ChevronLeft size={16} className="mr-2 group-hover:-translate-x-1 transition-transform" /> {isAdmin ? 'Kembali ke Detail Booking' : 'Kembali ke Detail'}
                </Link>

                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            {inspection.status === 'completed' ? (
                                <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100 uppercase tracking-widest">Laporan Resmi</span>
                            ) : (
                                <span className="text-[10px] font-black text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 uppercase tracking-widest">Belum Diverifikasi</span>
                            )}
                            <span className="text-[10px] font-black text-slate-500 bg-slate-100 px-2 py-0.5 rounded uppercase tracking-widest">{inspection.inspection_number}</span>
                        </div>
                        <h1 className="text-4xl font-black text-slate-900 tracking-tight">Hasil Inspeksi Kendaraan</h1>
                        <p className="text-slate-500 font-medium mt-2">Laporan kondisi menyeluruh untuk {booking.brand_name || booking.category_name || 'Kendaraan'} {booking.model_name || ''}</p>
                    </div>
                    <Button
                        onClick={handleDownloadPDF}
                        disabled={isDownloading}
                        className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 rounded-xl px-6 h-12 font-bold shadow-lg shadow-blue-100 flex items-center gap-2 shrink-0"
                    >
                        {isDownloading
                            ? <><Loader2 size={18} className="animate-spin" /> Memproses PDF...</>
                            : <><Download size={18} /> Unduh Laporan PDF</>
                        }
                    </Button>
                </div>

                {/* Status verifikasi (khusus admin) */}
                {isAdmin && inspection.status === 'pending_review' && (
                    <div className="mb-8 rounded-3xl border-2 border-amber-200 bg-amber-50 p-6">
                        <div className="flex items-center gap-2 text-amber-800 font-black text-lg">
                            <ShieldCheck size={20} /> Menunggu Verifikasi Admin
                        </div>
                        <p className="text-sm text-amber-800/90 mt-1 leading-relaxed">
                            Customer belum bisa melihat laporan ini. Periksa isi laporan beserta foto dan videonya,
                            lalu setujui untuk dikirim ke customer atau kembalikan ke inspektor bila ada yang perlu diperbaiki.
                        </p>
                        <div className="flex flex-wrap gap-2 mt-4">
                            <Button onClick={setujui} disabled={prosesVerifikasi} className="bg-green-600 hover:bg-green-700 rounded-xl font-bold gap-2">
                                {prosesVerifikasi ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />} Setujui &amp; Kirim ke Customer
                            </Button>
                            <Button variant="outline" onClick={() => { setAlasanRevisi(''); setDialogRevisi(true); }} disabled={prosesVerifikasi}
                                className="rounded-xl gap-2 bg-white border-red-200 text-red-600 hover:bg-red-50">
                                <XCircle size={16} /> Kembalikan untuk Revisi
                            </Button>
                        </div>
                    </div>
                )}
                {isAdmin && inspection.status === 'completed' && (
                    <div className="mb-8 rounded-2xl border border-green-200 bg-green-50 px-5 py-4 text-sm text-green-800 flex items-start gap-2">
                        <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                        <span>
                            <b>Sudah diverifikasi</b>{inspection.completed_at ? ` pada ${formatTanggalJam(inspection.completed_at)}` : ''}. Laporan ini sudah dapat dilihat customer.
                        </span>
                    </div>
                )}
                {isAdmin && inspection.status === 'in_progress' && (
                    <div className="mb-8 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm text-slate-700 flex items-start gap-2">
                        <Clock size={18} className="shrink-0 mt-0.5" />
                        <span><b>Masih dikerjakan inspektor.</b> Data di bawah adalah isian sementara dan belum dikirim untuk verifikasi.</span>
                    </div>
                )}

                {/* Peringatan komponen kritis */}
                {(() => {
                    const CRIT = ["sistem rem", "rangka & sasis", "bekas banjir", "bekas tabrakan", "sabuk pengaman", "airbag"];
                    const isCrit = (l: string) => CRIT.some((k) => (l || "").toLowerCase().includes(k));
                    const all = [
                        ...(inspection.exterior_checklist || []),
                        ...(inspection.interior_checklist || []),
                        ...(inspection.engine_checklist || []),
                        ...(inspection.kakikaki_checklist || []),
                    ];
                    const fails = all.filter((it: any) => isCrit(it.label) && (it.status === "rusak" || it.status === "kurang"));
                    if (fails.length === 0) return null;
                    return (
                        <div className="mb-8 rounded-3xl border-2 border-red-200 bg-red-50 p-6">
                            <div className="flex items-center gap-2 text-red-700 font-black text-lg">
                                <AlertTriangle size={20} /> Perhatian: Komponen Kritis Bermasalah
                            </div>
                            <p className="text-sm text-red-600 mt-1">
                                Komponen keselamatan/struktural berikut perlu perhatian serius. Skor keseluruhan sudah memperhitungkan hal ini.
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {fails.map((f: any, i: number) => (
                                    <span key={i} className="text-xs font-bold bg-white text-red-700 ring-1 ring-red-200 px-3 py-1 rounded-full">
                                        {f.label} — {f.status === "rusak" ? "Rusak" : "Kurang"}
                                    </span>
                                ))}
                            </div>
                        </div>
                    );
                })()}

                {/* Item yang tidak dapat diperiksa di lokasi (hasil uji lapangan 11/2026) */}
                {(() => {
                    const tdp = [
                        ...(inspection.exterior_checklist || []),
                        ...(inspection.interior_checklist || []),
                        ...(inspection.engine_checklist || []),
                        ...(inspection.kakikaki_checklist || []),
                    ].filter((it: any) => it?.status === 'tidak_diperiksa');
                    if (tdp.length === 0) return null;
                    return (
                        <div className="mb-8 rounded-3xl border border-amber-200 bg-amber-50 p-6">
                            <div className="flex items-center gap-2 text-amber-800 font-black text-lg">
                                <AlertTriangle size={20} /> {tdp.length} item tidak dapat diperiksa di lokasi
                            </div>
                            <p className="text-sm text-amber-800 mt-1">
                                Bagian berikut belum diperiksa, misalnya karena membutuhkan alat khusus atau harus dibongkar. Pertimbangkan pemeriksaan lanjutan di bengkel sebelum membeli.
                            </p>
                            <ul className="mt-3 space-y-1 text-sm text-amber-900">
                                {tdp.map((it: any, i: number) => (
                                    <li key={i}><b>{it.label}</b>{it.note ? ` — ${it.note}` : ''}</li>
                                ))}
                            </ul>
                        </div>
                    );
                })()}

                {/* Score Summary Card */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-10">
                    <Card className="md:col-span-1 border-none shadow-xl shadow-blue-100/50 bg-gradient-to-br from-blue-600 to-blue-700 text-white rounded-3xl overflow-hidden relative">
                         <div className="absolute -right-4 -top-4 opacity-10">
                             <Award size={120} />
                         </div>
                         <CardContent className="p-8 text-center relative z-10">
                             <p className="text-blue-100 text-[10px] font-black uppercase tracking-widest mb-4">Skor Keseluruhan</p>
                             <div className="w-24 h-24 rounded-full bg-white/20 flex items-center justify-center mx-auto mb-4 border-4 border-white/30">
                                 <span className="text-5xl font-black">{inspection.overall_score}</span>
                             </div>
                             <p className="text-blue-50 font-bold">{({ A: 'Kondisi Sangat Baik', B: 'Kondisi Baik', C: 'Kondisi Cukup', D: 'Kondisi Kurang', E: 'Kondisi Buruk' } as Record<string, string>)[inspection.overall_score] || 'Belum Dinilai'}</p>
                         </CardContent>
                    </Card>
                    
                    <div className="md:col-span-3 grid grid-cols-2 sm:grid-cols-4 gap-4">
                        {[
                            { label: 'Eksterior', score: inspection.exterior_score, icon: <Star size={18} /> },
                            { label: booking?.vehicle_type === 'motor' ? 'Instrumen' : 'Interior', score: inspection.interior_score, icon: <Activity size={18} /> },
                            { label: 'Mesin', score: inspection.engine_score, icon: <Settings size={18} /> },
                            { label: 'Kaki-kaki', score: inspection.kakikaki_score, icon: <Wrench size={18} /> }
                        ].map((s, i) => (
                            <Card key={i} className="border-none shadow-sm rounded-3xl p-6 flex flex-col justify-between">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="p-2 rounded-xl bg-slate-50 text-slate-400">{s.icon}</div>
                                    <span className={`text-2xl font-black px-3 py-1 rounded-xl ${getGradeColor(s.score)}`}>{s.score}</span>
                                </div>
                                <p className="text-xs font-black text-slate-400 uppercase tracking-widest">{s.label}</p>
                            </Card>
                        ))}
                    </div>
                </div>

                {semuaMedia.length > 0 && (
                    <button type="button" onClick={bukaTabMedia}
                        className="w-full mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 hover:bg-blue-50 px-5 py-4 text-left transition-colors">
                        <span className="flex items-center gap-3">
                            <span className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center"><Images size={20} /></span>
                            <span>
                                <span className="block font-black text-slate-900">Foto &amp; Video Inspeksi</span>
                                <span className="block text-sm text-slate-500">
                                    {jmlFoto} foto{jmlVideo > 0 ? ` · ${jmlVideo} video` : ''} — klik untuk melihat dan memperbesar
                                </span>
                            </span>
                        </span>
                        <span className="text-sm font-bold text-blue-600">Lihat semua →</span>
                    </button>
                )}

                <Tabs value={tab} onValueChange={(v: any) => setTab(String(v))} className="space-y-8" id="tab-laporan">
                    {/* Di HP deretan tab digeser ke samping, tidak melebarkan halaman */}
                    <div className="overflow-x-auto overflow-y-hidden -mx-4 px-4 sm:mx-0 sm:px-0">
                    <TabsList className="bg-slate-100/50 p-1 rounded-2xl h-14 group-data-horizontal/tabs:h-14 w-max">
                        <TabsTrigger value="overview" className="rounded-xl px-5 sm:px-8 font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all">Ikhtisar</TabsTrigger>
                        {semuaMedia.length > 0 && (
                            <TabsTrigger value="media" className="rounded-xl px-5 sm:px-8 font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all">
                                Foto &amp; Video ({semuaMedia.length})
                            </TabsTrigger>
                        )}
                        <TabsTrigger value="exterior" className="rounded-xl px-5 sm:px-8 font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all">Eksterior</TabsTrigger>
                        <TabsTrigger value="interior" className="rounded-xl px-5 sm:px-8 font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all">{booking?.vehicle_type === 'motor' ? "Instrumen & Kemudi" : "Interior"}</TabsTrigger>
                        <TabsTrigger value="engine" className="rounded-xl px-5 sm:px-8 font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all">Mesin</TabsTrigger>
                        <TabsTrigger value="kakikaki" className="rounded-xl px-5 sm:px-8 font-bold data-[state=active]:bg-white data-[state=active]:shadow-sm transition-all">Kaki-kaki</TabsTrigger>
                    </TabsList>
                    </div>

                    <TabsContent value="media" className="animate-in fade-in slide-in-from-bottom-4">
                        <p className="text-sm text-slate-500 mb-6">
                            <b className="text-slate-800">{jmlFoto} foto{jmlVideo > 0 ? ` · ${jmlVideo} video` : ''}</b> dari hasil inspeksi.
                            Klik untuk memperbesar; gunakan tombol panah (atau geser di HP) untuk berpindah.
                        </p>
                        <div className="space-y-8">
                            {kelompokkanMedia(semuaMedia).map(([grup, daftar]) => (
                                <div key={grup}>
                                    <h3 className="text-lg font-black text-slate-900 mb-3 flex items-center gap-2">
                                        {grup}
                                        <span className="text-xs font-bold text-slate-400">
                                            {daftar.filter((d) => d.m.type === 'image').length} foto
                                            {daftar.some((d) => d.m.type === 'video') && <> · <IkonVideo size={12} className="inline -mt-0.5" /> {daftar.filter((d) => d.m.type === 'video').length} video</>}
                                        </span>
                                    </h3>
                                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                                        {daftar.map(({ m, i }) => (
                                            <div key={i}>
                                                <MediaThumb m={m} onClick={() => setMediaIdx(i)} className="w-full aspect-square" />
                                                <p className="text-[10px] text-slate-500 mt-1 leading-tight text-center line-clamp-2">{m.caption}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </TabsContent>

                    <TabsContent value="overview" className="space-y-8 animate-in fade-in slide-in-from-bottom-4">
                        {/* Informasi Kendaraan */}
                        <Card className="border-none shadow-sm rounded-3xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b p-6">
                                <CardTitle className="text-lg flex items-center gap-2"><Car className="text-blue-600" size={20} /> Informasi Kendaraan</CardTitle>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                    {[
                                        ['Merek', inspection.brand || booking?.brand_name],
                                        ['Model', inspection.model || booking?.model_name],
                                        ['Tipe/Varian', inspection.variant],
                                        ['Tahun', inspection.year],
                                        ['Warna Eksterior', capWords(inspection.exterior_color)],
                                        ['Warna Interior', capWords(inspection.interior_color)],
                                        ['Bahan Interior', capWords(inspection.interior_material)],
                                        ['Kapasitas Mesin', inspection.engine_size ? `${inspection.engine_size} cc` : null],
                                        ['Bahan Bakar', capWords(inspection.fuel)],
                                        ['Plat Nomor', inspection.plate_number ? String(inspection.plate_number).toUpperCase() : null],
                                        ['Odometer', inspection.odometer ? `${Number(inspection.odometer).toLocaleString('id-ID')} ${inspection.odometer_unit === 'mi' ? 'mi' : 'km'}` : null],
                                        ['Transmisi', capWords(inspection.transmission)],
                                        ['No. Rangka / VIN', inspection.chassis_number || inspection.vin],
                                        ['No. Mesin', inspection.engine_number],
                                        ['Kepemilikan', [capWords(inspection.ownership), inspection.ownership_number ? `(Tangan ke-${inspection.ownership_number})` : ''].filter(Boolean).join(' ')],
                                        ['Pajak Berlaku', inspection.tax_valid_until ? formatTanggal(inspection.tax_valid_until) : null],
                                        ['Servis Terakhir', [inspection.last_service_date ? formatTanggal(inspection.last_service_date) : '', inspection.last_service_km ? `${Number(inspection.last_service_km).toLocaleString('id-ID')} km` : ''].filter(Boolean).join(' • ')],
                                        ['Jenis', capWords(booking?.vehicle_type)],
                                        ['Paket', booking?.category_name],
                                    ].filter(([, v]: any) => v && String(v).trim()).map(([label, val]: any, i: number) => (
                                        <div key={i}>
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">{label}</p>
                                            <p className="font-bold text-slate-900 break-words">{val || '-'}</p>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                        {(() => {
                          let photos: any = null;
                          try { photos = typeof inspection.images === 'string' ? JSON.parse(inspection.images) : inspection.images; } catch { photos = null; }
                          const sides = [['front','Tampak Depan'],['rear','Tampak Belakang'],['left','Tampak Kiri'],['right','Tampak Kanan'],['perspective_fl','Perspektif Depan-Kiri'],['perspective_br','Perspektif Belakang-Kanan']];
                          const valid = photos && typeof photos === 'object' && !Array.isArray(photos) ? sides.filter(([k]) => photos[k]) : [];
                          if (valid.length === 0) return null;
                          return (
                            <div>
                                <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 mb-4">
                                    <Camera className="text-blue-600" size={24} /> Foto Keseluruhan Kendaraan
                                </h3>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                    {valid.map(([k, label]) => (
                                        <div key={k}>
                                            <button
                                                type="button"
                                                onClick={() => openMedia({ type: 'image', src: getFileUrl(photos[k]), caption: label as string })}
                                                className="group relative w-full h-40 rounded-2xl overflow-hidden border border-slate-100 block"
                                            >
                                                <img src={getFileUrl(photos[k])} alt={label} className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                                                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                                                    <Maximize2 size={22} className="text-white opacity-0 group-hover:opacity-100 drop-shadow" />
                                                </span>
                                            </button>
                                            <p className="text-xs font-bold text-slate-500 mt-2 text-center">{label}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                          );
                        })()}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-6">
                                <h3 className="text-xl font-black text-slate-900 flex items-center gap-2">
                                    <Info className="text-blue-600" size={24} /> Catatan Inspektor
                                </h3>
                                <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm leading-relaxed text-slate-600">
                                    {inspection.notes || "Tidak ada catatan khusus."}
                                </div>
                                
                                <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 mt-10">
                                    <ShieldCheck className="text-green-600" size={24} /> Rekomendasi
                                </h3>
                                <div className="bg-green-50/50 p-8 rounded-[40px] border border-green-100 text-slate-700">
                                    {inspection.recommendations || "Kendaraan dalam kondisi prima, tidak ada rekomendasi perbaikan mendesak."}
                                </div>

                                {inspection.estimated_price > 0 && (
                                  <>
                                    <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 mt-10">
                                        <TrendingUp className="text-blue-600" size={24} /> Analisis Harga Pasar
                                    </h3>
                                    <div className="bg-blue-600 p-8 rounded-[40px] text-white">
                                        <p className="text-xs uppercase tracking-widest font-bold text-blue-100">Estimasi Harga Jual menurut Inspektor</p>
                                        <p className="text-4xl font-black mt-2">{rupiah(inspection.estimated_price)}</p>
                                        <p className="text-[11px] text-blue-100 leading-relaxed mt-4">
                                            Estimasi nilai pasar wajar berdasarkan kondisi aktual hasil inspeksi. Angka ini adalah perkiraan, bukan harga jual pasti.
                                        </p>
                                    </div>
                                  </>
                                )}

                                <KesesuaianHarga inspection={inspection} booking={booking} />
                            </div>

                            <div className="space-y-6 text-center">
                                <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 justify-center">
                                    <Activity className="text-red-600" size={24} /> Diagram Bodi
                                </h3>
                                {(() => {
                                    const VIEW_LABELS: Record<string, string> = { atas: 'Atas', depan: 'Depan', belakang: 'Belakang', kiri: 'Kiri', kanan: 'Kanan' };
                                    const pts = inspection.body_diagram || [];
                                    const viewsWithPoints = ['atas', 'depan', 'belakang', 'kiri', 'kanan'].filter(v => pts.some((p: any) => (p.view || 'atas') === v));
                                    const shown = viewsWithPoints.length > 0 ? viewsWithPoints : ['atas'];
                                    // pastikan bodyView valid; kalau tidak, pakai yang pertama
                                    const activeView = shown.includes(bodyView) ? bodyView : shown[0];
                                    if (activeView !== bodyView) setTimeout(() => setBodyView(activeView), 0);
                                    if (shown.length <= 1) return null;
                                    return (
                                        <div className="flex flex-wrap justify-center gap-2">
                                            {shown.map(v => (
                                                <button
                                                    key={v}
                                                    type="button"
                                                    onClick={() => setBodyView(v)}
                                                    className={`px-4 py-1.5 rounded-full text-sm font-bold transition-all ${activeView === v ? 'bg-blue-600 text-white shadow' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}
                                                >
                                                    {VIEW_LABELS[v]} <span className="opacity-70">({pts.filter((p: any) => (p.view || 'atas') === v).length})</span>
                                                </button>
                                            ))}
                                        </div>
                                    );
                                })()}
                                <div className="bg-slate-50 rounded-[40px] p-10 flex items-center justify-center relative">
                                    {(() => {
                                      const isMtr = booking?.vehicle_type === 'motor';
                                      let cfg: any = {};
                                      try { cfg = typeof inspection.vehicle_config === 'string' ? JSON.parse(inspection.vehicle_config) : (inspection.vehicle_config || {}); } catch { cfg = {}; }
                                      const catName = booking?.category_name || '';
                                      const typeKey = isMtr
                                        ? (cfg.motortype || motorTypeFromCat(catName) || 'motor')
                                        : (cfg.bodytype || bodyTypeFromCat(catName) || 'mobil');
                                      const kind = isMtr ? 'motor' : 'mobil';
                                      const pick = (v: string) => diagramSettings[`diagram_${typeKey}_${v}`] || diagramSettings[`diagram_${kind}_${v}`] || "";
                                      const custom = pick(bodyView) || pick('atas') || diagramSettings[`diagram_${kind}`] || "";
                                      if (custom) return (
                                        <svg viewBox="0 0 400 200" className="w-full max-w-sm">
                                            <image href={getFileUrl(custom)} x="0" y="0" width="400" height="200" preserveAspectRatio="xMidYMid meet" />
                                            {inspection.body_diagram?.filter((p: any) => (p.view || "atas") === bodyView).map((p: any) => (
                                                <circle key={p.id} cx={p.x * 4} cy={p.y * 2} r="6" fill={POINT_STATUS_HEX[p.status] || "#ef4444"} stroke="white" strokeWidth="1.5" />
                                            ))}
                                        </svg>
                                      );
                                      return booking?.vehicle_type === 'motor' ? (
                                        <svg viewBox="0 0 400 200" className="w-full max-w-sm">
                                            {/* Front wheel */}
                                            <circle cx="100" cy="130" r="28" fill="white" stroke="#cbd5e1" strokeWidth="3" />
                                            <circle cx="100" cy="130" r="10" fill="none" stroke="#cbd5e1" strokeWidth="2" />
                                            
                                            {/* Rear wheel */}
                                            <circle cx="300" cy="130" r="28" fill="white" stroke="#cbd5e1" strokeWidth="3" />
                                            <circle cx="300" cy="130" r="10" fill="none" stroke="#cbd5e1" strokeWidth="2" />
                                            
                                            {/* Frame / Engine */}
                                            <path d="M100,130 L140,80 L280,80 L300,130 M140,80 L180,120 L270,120 L280,80 L240,50 L160,50 Z" fill="none" stroke="#cbd5e1" strokeWidth="3" />
                                            
                                            {/* Seat (Jok) */}
                                            <path d="M170,50 Q210,42 250,50 L260,65 L160,65 Z" fill="white" stroke="#cbd5e1" strokeWidth="2" />
                                            
                                            {/* Handlebar (Stang) */}
                                            <path d="M140,80 L130,40 L110,40 M130,40 L150,38" fill="none" stroke="#cbd5e1" strokeWidth="3" />
                                            
                                            {/* Exhaust */}
                                            <path d="M220,125 L320,115" fill="none" stroke="#cbd5e1" strokeWidth="3" />
                                            
                                            {/* Fuel tank */}
                                            <path d="M140,80 C150,55 180,45 200,50 L195,80 Z" fill="white" stroke="#cbd5e1" strokeWidth="2" />

                                            {/* Markers */}
                                            {inspection.body_diagram?.filter((p: any) => (p.view || "atas") === bodyView).map((p: any) => (
                                                <circle key={p.id} cx={p.x * 4} cy={p.y * 2} r="6" fill={POINT_STATUS_HEX[p.status] || "#ef4444"} stroke="white" strokeWidth="1.5" />
                                            ))}
                                        </svg>
                                    ) : (
                                        <svg viewBox="0 0 400 200" className="w-full max-w-sm">
                                            <path d="M50,100 Q50,40 100,30 L300,30 Q350,40 350,100 Q350,160 300,170 L100,170 Q50,160 50,100" fill="white" stroke="#cbd5e1" strokeWidth="2" />
                                            <rect x="90" y="45" width="220" height="110" rx="20" fill="none" stroke="#f1f5f9" strokeWidth="2" />
                                            {inspection.body_diagram?.filter((p: any) => (p.view || "atas") === bodyView).map((p: any) => (
                                                <circle key={p.id} cx={p.x * 4} cy={p.y * 2} r="6" fill={POINT_STATUS_HEX[p.status] || "#ef4444"} stroke="white" strokeWidth="1.5" />
                                            ))}
                                        </svg>
                                      );
                                    })()}
                                </div>
                                <div className="flex flex-wrap justify-center gap-3">
                                    {inspection.body_diagram?.map((p: any, i: number) => (
                                        <span key={i} className={`text-[10px] font-bold px-3 py-1 rounded-full border uppercase ${POINT_STATUS_STYLE[p.status] || POINT_STATUS_STYLE.dent}`}>Titik {i+1}{p.view ? ` · ${p.view}` : ''}: {POINT_STATUS_LABEL[p.status] || 'Dent'}{p.note ? ` — ${p.note}` : ''}</span>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {(() => {
                          let panels: any[] = [];
                          try { panels = typeof inspection.body_panels === 'string' ? JSON.parse(inspection.body_panels) : (inspection.body_panels || []); } catch { panels = []; }
                          const hasVin = inspection.vin && String(inspection.vin).trim() !== '';
                          const samsatStatus = inspection.samsat_status || 'belum_dicek';
                          const hasSamsat = samsatStatus !== 'belum_dicek' || inspection.samsat_screenshot;
                          const issues = Array.isArray(panels) ? panels.filter((p: any) => p.status && p.status !== 'normal') : [];
                          if (!hasVin && !hasSamsat && issues.length === 0 && (!Array.isArray(panels) || panels.length === 0)) return null;
                          const STATUS_STYLE: Record<string, string> = {
                            normal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                            scratch: 'bg-blue-50 text-blue-700 border-blue-200',
                            dent: 'bg-amber-50 text-amber-700 border-amber-200',
                            repaint: 'bg-violet-50 text-violet-700 border-violet-200',
                            accident: 'bg-red-50 text-red-700 border-red-200',
                          };
                          const STATUS_LABEL: Record<string, string> = { normal: 'Normal', scratch: 'Scratch', dent: 'Dent', repaint: 'Repaint', accident: 'Accident' };
                          return (
                            <div className="mt-4 space-y-4">
                                {(() => {
                                    let cfg: any = inspection.vehicle_config;
                                    if (typeof cfg === 'string') { try { cfg = JSON.parse(cfg); } catch { cfg = null; } }
                                    if (!cfg || Object.keys(cfg).length === 0) return null;
                                    const L: Record<string, Record<string, string>> = {
                                        transmission: { manual: 'Manual', matic: 'Matic', otomatis: 'Otomatis', cvt: 'CVT', 'semi-otomatis': 'Semi-Otomatis', bebek: 'Bebek', kopling: 'Kopling Manual', trail: 'Trail', sport: 'Sport' },
                                        chassis: { monokok: 'Monokok', ladder: 'Ladder Frame' },
                                        origin: { jepang: 'Jepang/Asia', eropa: 'Eropa', lainnya: 'Lainnya' },
                                        powersteering: { hidraulik: 'Hidraulik', elektrik: 'Elektrik (EPS)', manual: 'Manual' },
                                        fuel: { bensin: 'Bensin', diesel: 'Diesel', hybrid: 'Hybrid', listrik: 'Listrik (EV)', hidrogen: 'Hidrogen (FCEV)' },
                                        drivetrain: { fwd: 'FWD (Depan)', rwd: 'RWD (Belakang)', awd: 'AWD/4WD' },
                                        throttle: { kabel: 'Tali Gas Konvensional', tbw: 'Throttle-by-Wire' },
                                    };
                                    const NAMES: Record<string, string> = { transmission: 'Transmisi', chassis: 'Jenis Sasis', origin: 'Asal Merek', powersteering: 'Power Steering', fuel: 'Bahan Bakar', drivetrain: 'Penggerak', throttle: 'Sistem Gas' };
                                    const entries = Object.keys(NAMES).filter(k => cfg[k]);
                                    if (entries.length === 0) return null;
                                    return (
                                        <div className="bg-white rounded-2xl border border-slate-100 p-5">
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Konfigurasi Kendaraan</p>
                                            <div className="grid grid-cols-2 gap-3">
                                                {entries.map(k => (
                                                    <div key={k} className="flex items-center justify-between gap-2 text-sm">
                                                        <span className="text-slate-500">{NAMES[k]}</span>
                                                        <span className="font-bold text-slate-800">{L[k]?.[cfg[k]] || capWords(cfg[k])}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })()}
                                {hasVin && (
                                    <div className="bg-white rounded-2xl border border-slate-100 p-5">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Nomor VIN</p>
                                        <p className="text-lg font-black text-slate-900 font-mono tracking-wider mt-1">{inspection.vin}</p>
                                        {inspection.vin_manufacturer && (
                                            <span className="inline-block mt-1 text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">{inspection.vin_manufacturer}</span>
                                        )}
                                    </div>
                                )}
                                {hasSamsat && (() => {
                                    const ss: Record<string, { label: string; cls: string }> = {
                                        valid: { label: 'Dokumen Valid (Asli)', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
                                        tidak_valid: { label: 'Tidak Valid / Bodong', cls: 'text-red-700 bg-red-50 border-red-200' },
                                        belum_dicek: { label: 'Belum Dicek', cls: 'text-slate-600 bg-slate-50 border-slate-200' },
                                    };
                                    const st = ss[samsatStatus] || ss.belum_dicek;
                                    return (
                                        <div className="bg-white rounded-2xl border border-slate-100 p-5">
                                            <div className="flex items-center justify-between">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Verifikasi Dokumen (Samsat)</p>
                                                <span className={`text-xs font-black px-3 py-1 rounded-full border ${st.cls}`}>{st.label}</span>
                                            </div>
                                            {inspection.samsat_screenshot && (
                                                <button
                                                    type="button"
                                                    onClick={() => openMedia({ type: 'image', src: getFileUrl(inspection.samsat_screenshot), caption: 'Bukti Screenshot Samsat' })}
                                                    className="group relative block mt-3 w-full rounded-xl overflow-hidden border border-slate-100 bg-slate-50"
                                                >
                                                    <img src={getFileUrl(inspection.samsat_screenshot)} alt="Bukti Samsat" className="w-full max-h-64 object-contain" />
                                                    <span className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                                                        <Maximize2 size={20} className="text-white opacity-0 group-hover:opacity-100 drop-shadow" />
                                                    </span>
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}
                                {Array.isArray(panels) && panels.length > 0 && (
                                    <div>
                                        <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 mb-4">
                                            <Wrench className="text-blue-600" size={24} /> Kondisi Body ({issues.length} bagian bermasalah)
                                        </h3>
                                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                            {panels.map((p: any, i: number) => (
                                                <div key={i} className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-sm ${STATUS_STYLE[p.status] || STATUS_STYLE.normal}`}>
                                                    <span className="font-bold truncate">{p.label}</span>
                                                    <span className="text-[10px] font-black uppercase">{STATUS_LABEL[p.status] || p.status}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                          );
                        })()}

                        {(() => {
                          let items: any[] = [];
                          try { items = typeof inspection.repair_items === 'string' ? JSON.parse(inspection.repair_items) : (inspection.repair_items || []); } catch { items = []; }
                          if (!Array.isArray(items) || items.length === 0) return null;
                          const total = items.reduce((s, r) => s + (Number(r.cost) || 0), 0);
                          return (
                            <div className="mt-4">
                                <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 mb-4">
                                    <Wrench className="text-blue-600" size={24} /> Estimasi Biaya Perbaikan
                                </h3>
                                <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="bg-slate-50 text-slate-500 text-xs uppercase">
                                                <th className="text-left font-bold px-6 py-3">Part yang Perlu Diperbaiki</th>
                                                <th className="text-right font-bold px-6 py-3">Estimasi Biaya</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((r, i) => (
                                                <tr key={i} className="border-t border-slate-50">
                                                    <td className="px-6 py-3 text-slate-700 font-medium">{r.part}</td>
                                                    <td className="px-6 py-3 text-right text-slate-700 font-bold">{rupiah(Number(r.cost) || 0)}</td>
                                                </tr>
                                            ))}
                                            <tr className="border-t-2 border-slate-100 bg-blue-50/40">
                                                <td className="px-6 py-3 font-black text-slate-900">TOTAL</td>
                                                <td className="px-6 py-3 text-right font-black text-blue-600 text-base">{rupiah(total)}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                                <p className="text-xs text-slate-400 mt-2">Angka di atas adalah perkiraan biaya perbaikan, bukan harga pasti.</p>
                            </div>
                          );
                        })()}
                    </TabsContent>

                    <TabsContent value="exterior" className="animate-in fade-in slide-in-from-bottom-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {inspection.exterior_checklist?.map((item: any) => (
                                <ReportItem key={item.id} {...item} onOpenMedia={openMedia} />
                            ))}
                        </div>
                    </TabsContent>

                    <TabsContent value="interior" className="animate-in fade-in slide-in-from-bottom-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {inspection.interior_checklist?.map((item: any) => (
                                <ReportItem key={item.id} {...item} onOpenMedia={openMedia} />
                            ))}
                        </div>
                    </TabsContent>

                    <TabsContent value="engine" className="animate-in fade-in slide-in-from-bottom-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {inspection.engine_checklist?.map((item: any) => (
                                <ReportItem key={item.id} {...item} onOpenMedia={openMedia} />
                            ))}
                        </div>
                    </TabsContent>

                    <TabsContent value="kakikaki" className="animate-in fade-in slide-in-from-bottom-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {inspection.kakikaki_checklist?.map((item: any) => (
                                <ReportItem key={item.id} {...item} onOpenMedia={openMedia} />
                            ))}
                        </div>
                    </TabsContent>
                </Tabs>

                {/* Referensi Bengkel */}
                {workshops.length > 0 && (() => {
                  const recIds = Array.isArray(inspection.recommended_workshops) ? inspection.recommended_workshops.map((x: any) => Number(x)) : [];
                  const inspectorPicks = recIds.length ? workshops.filter((w: any) => recIds.includes(Number(w.id))) : [];
                  const useInspector = inspectorPicks.length > 0;
                  const ranked = useInspector ? inspectorPicks : analyzeWorkshops(workshops, inspection);
                  return (
                    <div className="mt-12">
                        <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 mb-2">
                            <Wrench className="text-blue-600" size={24} /> Referensi Bengkel
                        </h3>
                        <p className="text-slate-500 text-sm mb-3">
                            {useInspector
                                ? `Daftar bengkel di ${booking?.city_name || 'kota Anda'} yang bidang keahliannya sesuai dengan temuan pada ${isAdmin ? 'kendaraan ini' : 'kendaraan Anda'}, dipilihkan oleh inspektor.`
                                : `Daftar bengkel di ${booking?.city_name || 'kota Anda'}, diurutkan menurut kesesuaian dengan bagian yang perlu perbaikan.`}
                        </p>
                        {/* AutoVision adalah pihak pemeriksa yang independen. Daftar ini
                            bersifat informasi, bukan jaminan atas hasil pekerjaan bengkel. */}
                        <p className="text-xs text-slate-400 bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 mb-6 leading-relaxed">
                            AutoVision adalah pihak pemeriksa yang independen dan tidak berafiliasi dengan bengkel mana pun.
                            Daftar ini disediakan sebagai informasi awal, bukan jaminan atas mutu, harga, maupun hasil pekerjaan.
                            Silakan bandingkan sendiri sebelum memutuskan.
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {ranked.map((w) => (
                                <div key={w.id} className={`bg-white p-6 rounded-3xl border hover:shadow-lg transition-all ${w._priority === 1 ? 'border-blue-200 ring-1 ring-blue-100' : 'border-slate-100'}`}>
                                    <div className="flex items-start justify-between mb-3">
                                        <div className="bg-blue-50 text-blue-600 w-11 h-11 rounded-2xl flex items-center justify-center">
                                            <Wrench size={20} />
                                        </div>
                                        {/* Lencana keahlian menggantikan bintang penilaian.
                                            Penilaian sebelumnya diisi manual oleh admin sehingga
                                            tidak mencerminkan pengalaman pengguna mana pun. */}
                                        {w._priority === 1 && (
                                            <span className="text-[10px] font-black text-blue-700 bg-blue-50 border border-blue-100 px-2 py-1 rounded-full uppercase tracking-wide">
                                                Sesuai Temuan
                                            </span>
                                        )}
                                    </div>
                                    <h4 className="font-black text-slate-900 leading-tight">{w.name}</h4>
                                    {/* Bengkel dari Google Maps: rating & status buka diambil langsung dari Google */}
                                    {w.sumber === 'google' && (w.rating != null || w.open_now != null) && (
                                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
                                            {w.rating != null && (
                                                <span className="font-bold text-amber-600">
                                                    ★ {Number(w.rating).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                                                    {w.rating_count != null && <span className="font-normal text-slate-400"> ({Number(w.rating_count).toLocaleString('id-ID')} ulasan Google)</span>}
                                                </span>
                                            )}
                                            {w.open_now != null && (
                                                <span className={w.open_now ? 'font-semibold text-green-600' : 'font-semibold text-slate-400'}>
                                                    {w.open_now ? 'Buka sekarang' : 'Sedang tutup'}
                                                </span>
                                            )}
                                        </p>
                                    )}
                                    {w.specialization && (
                                        <span className="inline-block text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full mt-1 uppercase">{w.specialization}</span>
                                    )}
                                    {w._reason && (
                                        <p className={`text-xs mt-2 leading-snug flex items-start gap-1 ${w._priority === 1 ? 'text-blue-700 font-semibold' : 'text-slate-400'}`}>
                                            {w._priority === 1 && <ShieldCheck size={13} className="mt-0.5 shrink-0" />}
                                            {w._reason}
                                        </p>
                                    )}
                                    <div className="mt-4 space-y-2 text-sm text-slate-500">
                                        {w.address && (
                                            <p className="flex items-start gap-2"><MapPin size={14} className="mt-0.5 shrink-0" /> {w.address}{w.city_name ? `, ${w.city_name}` : ''}</p>
                                        )}
                                        {w.phone && (
                                            <p className="flex items-center gap-2">
                                                <Phone size={14} className="shrink-0" />
                                                <a href={`tel:${w.phone}`} className="hover:underline">{w.phone}</a>
                                                <a
                                                    href={`https://wa.me/${String(w.phone).replace(/\D/g,'').replace(/^0/, '62')}`}
                                                    target="_blank" rel="noopener noreferrer"
                                                    className="text-[10px] font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded-full hover:bg-green-100"
                                                >WhatsApp</a>
                                            </p>
                                        )}
                                        {w.maps_url && (
                                            <a href={w.maps_url} target="_blank" rel="noopener noreferrer"
                                               className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline">
                                                <MapPin size={13} /> Buka di Google Maps
                                            </a>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {ranked.some((w: any) => w.sumber === 'google') && (
                            <p className="mt-3 text-right text-[11px] text-slate-400">
                                {ranked.every((w: any) => w.sumber === 'google') ? 'Data bengkel bersumber dari Google Maps.' : 'Sebagian data bengkel bersumber dari Google Maps.'}
                            </p>
                        )}
                    </div>
                  );
                })()}
            </div>

            <MediaLightbox items={semuaMedia} index={mediaIdx} onClose={() => setMediaIdx(null)} onChange={setMediaIdx} />

            {/* Dialog kembalikan untuk revisi (admin) */}
            <Dialog open={dialogRevisi} onOpenChange={setDialogRevisi}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-black text-red-600">Kembalikan untuk Revisi</DialogTitle>
                        <DialogDescription>
                            Laporan {inspection.inspection_number} dikembalikan ke inspektor. Tuliskan bagian yang perlu diperbaiki.
                        </DialogDescription>
                    </DialogHeader>
                    <Textarea
                        value={alasanRevisi}
                        onChange={(e) => setAlasanRevisi(e.target.value)}
                        placeholder="Mis. Foto bagian mesin kurang jelas, mohon ambil ulang."
                        className="rounded-xl min-h-[100px]"
                    />
                    <DialogFooter className="gap-2">
                        <Button variant="outline" className="rounded-xl" onClick={() => setDialogRevisi(false)}>Batal</Button>
                        <Button className="rounded-xl bg-red-600 hover:bg-red-700 gap-2" onClick={kembalikanRevisi} disabled={prosesVerifikasi}>
                            {prosesVerifikasi ? <Loader2 size={16} className="animate-spin" /> : <XCircle size={16} />} Kembalikan
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Layout>
    );
}
