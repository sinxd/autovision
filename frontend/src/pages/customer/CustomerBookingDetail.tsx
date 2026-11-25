import { useState, useEffect } from "react";
import { formatTanggal, formatTanggalJam, formatJam } from "@/lib/utils";
import { useParams, Link, useNavigate } from "react-router-dom";
import CustomerLayout from "@/components/layout/CustomerLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge, PaymentBadge, labelMetodeBayar } from "@/components/shared/StatusBadge";
import {
    Calendar, MapPin, Car, User,
    FileText, ArrowLeft, Clock, MessageSquare,
    ChevronRight, ShieldCheck, Info, Loader2, CheckCircle2, XCircle, CreditCard
} from "lucide-react";
import api from "@/lib/api";
import { useSandbox } from "@/context/SandboxContext";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
    Dialog, DialogContent, DialogHeader,
    DialogTitle, DialogDescription, DialogFooter
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

export default function CustomerBookingDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [booking, setBooking] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isCancelOpen, setIsCancelOpen] = useState(false);
    const [cancelReason, setCancelReason] = useState("");
    const [isCancelling, setIsCancelling] = useState(false);
    const [isCheckingPayment, setIsCheckingPayment] = useState(false);
    const [reviewRating, setReviewRating] = useState(0);
    const [reviewComment, setReviewComment] = useState("");
    const [submittingReview, setSubmittingReview] = useState(false);
    const [reschedulingAs, setReschedulingAs] = useState<"accept" | "decline" | null>(null);
    const [isDeclineOpen, setIsDeclineOpen] = useState(false);
    const [declineReason, setDeclineReason] = useState("");
    const [refundBank, setRefundBank] = useState({ bank_name: "", bank_account_number: "", bank_account_name: "" });
    // Rekening refund yang dilengkapi SETELAH pembatalan (mis. booking lunas
    // dibatalkan admin, sehingga customer belum pernah mengisi rekening).
    const [rekeningSusulan, setRekeningSusulan] = useState({ bank_name: "", bank_account_number: "", bank_account_name: "" });
    const [savingRekening, setSavingRekening] = useState(false);

    // Mode sandbox: lunasi booking tanpa Midtrans (uji coba & screenshot).
    const { sandbox } = useSandbox();
    const [isSimulating, setIsSimulating] = useState(false);
    const handleSimulatePayment = async () => {
        setIsSimulating(true);
        try {
            const res = await api.post(`/payments/${id}/simulate`);
            toast.success(res.data?.message || "Pembayaran disimulasikan.");
            const fresh = await api.get(`/bookings/${id}`);
            setBooking(fresh.data);
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Gagal mensimulasikan pembayaran.");
        } finally {
            setIsSimulating(false);
        }
    };

    const handlePayment = async () => {
        setIsProcessing(true);
        try {
            // 1. Get Snap token from backend
            const response = await api.post(`/payments/${id}/pay`);
            const { snapToken } = response.data;

            // 2. Call Midtrans Snap pay
            if ((window as any).snap) {
                (window as any).snap.pay(snapToken, {
                    onSuccess: async function (result: any) {
                        // (#4) Verifikasi otomatis: cek status langsung ke Midtrans
                        // lalu sinkronkan, tanpa bergantung pada webhook.
                        try { await api.post(`/payments/${id}/status`); } catch {}
                        toast.success("Pembayaran berhasil!");
                        const res = await api.get(`/bookings/${id}`);
                        setBooking(res.data);
                    },
                    onPending: async function (result: any) {
                        try { await api.post(`/payments/${id}/status`); } catch {}
                        toast.info("Pembayaran tertunda. Harap selesaikan pembayaran Anda.");
                        try { const res = await api.get(`/bookings/${id}`); setBooking(res.data); } catch {}
                    },
                    onError: function (result: any) {
                        toast.error("Pembayaran gagal. Silakan coba lagi.");
                    },
                    onClose: async function () {
                        // VA/QRIS dibayar di luar popup. Saat ditutup, cek status
                        // ke Midtrans kalau-kalau sudah dibayar (mis. via simulator).
                        try { await api.post(`/payments/${id}/status`); } catch {}
                        try { const res = await api.get(`/bookings/${id}`); setBooking(res.data); } catch {}
                        toast.info("Jika sudah membayar (VA/QRIS), klik \"Cek Status Pembayaran\" untuk memperbarui.");
                    }
                });
            } else {
                toast.error("Midtrans Snap SDK tidak termuat. Silakan refresh halaman.");
            }
        } catch (error: any) {
            console.error("Payment Error:", error);
            toast.error(error.response?.data?.message || "Gagal memproses pembayaran.");
        } finally {
            setIsProcessing(false);
        }
    };

    // Cek & sinkronkan status pembayaran langsung ke Midtrans (untuk VA/QRIS yang
    // dibayar di luar popup, atau saat webhook tidak tersedia di localhost).
    const refreshPaymentStatus = async () => {
        setIsCheckingPayment(true);
        try {
            const res = await api.post(`/payments/${id}/status`);
            const bk = await api.get(`/bookings/${id}`);
            setBooking(bk.data);
            if (res.data?.payment_status === 'paid') toast.success("Pembayaran terverifikasi! 🎉");
            else if (res.data?.payment_status === 'pending') toast.info("Pembayaran masih menunggu. Selesaikan dulu di aplikasi/simulator, lalu cek lagi.");
            else toast.info("Belum ada pembayaran yang terdeteksi.");
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Gagal mengecek status pembayaran.");
        } finally {
            setIsCheckingPayment(false);
        }
    };

    const simpanRekeningRefund = async () => {
        setSavingRekening(true);
        try {
            const res = await api.put(`/bookings/${id}/refund-account`, rekeningSusulan);
            toast.success(res.data?.message || "Rekening tersimpan.");
            const fresh = await api.get(`/bookings/${id}`);
            setBooking(fresh.data);
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Gagal menyimpan rekening.");
        } finally {
            setSavingRekening(false);
        }
    };

    const handleCancel = async () => {
        setIsCancelling(true);
        try {
            const resCancel = await api.put(`/bookings/${id}/cancel`, {
                reason: cancelReason.trim() || undefined,
                ...(berhakRefund ? refundBank : {}),
            });
            toast.success(resCancel.data?.message || "Booking berhasil dibatalkan.");
            setIsCancelOpen(false);
            setCancelReason("");
            // Re-fetch to reflect new status
            const res = await api.get(`/bookings/${id}`);
            setBooking(res.data);
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Gagal membatalkan booking.");
        } finally {
            setIsCancelling(false);
        }
    };

    // ── Konfirmasi jadwal ulang ─────────────────────────────────────────────
    // Usulan jadwal dari admin belum berlaku sampai customer menyetujuinya.
    const hasPendingReschedule = booking
        && booking.status === 'reschedule_pending'
        && !!booking.pending_date;

    const handleReschedule = async (aksi: "accept" | "decline") => {
        setReschedulingAs(aksi);
        try {
            await api.put(`/bookings/${id}/reschedule/${aksi}`, {
                reason: aksi === "decline" ? (declineReason.trim() || undefined) : undefined,
            });
            toast.success(aksi === "accept"
                ? "Jadwal baru dikonfirmasi. Email konfirmasi telah dikirim."
                : "Usulan jadwal ditolak. Tim kami akan mengusulkan jadwal lain.");
            setIsDeclineOpen(false);
            setDeclineReason("");
            const res = await api.get(`/bookings/${id}`);
            setBooking(res.data);
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Gagal memproses konfirmasi jadwal.");
        } finally {
            setReschedulingAs(null);
        }
    };

    // Booking boleh dibatalkan selama inspeksi belum berjalan. Yang sudah
    // dibayar kini juga bisa — dananya masuk alur refund.
    const canCancel = booking
        && ['pending', 'confirmed', 'needs_reschedule', 'reschedule_pending'].includes(booking.status);

    // Sudah dibayar -> pembatalan memicu refund, jadi butuh rekening tujuan.
    const perluRekeningRefund = booking?.payment_status === 'paid';
    // Kebijakan (sama dengan backend refundController): >= 24 jam sebelum jadwal dana kembali
    // 95% (potongan biaya administrasi 5%), kurang dari itu hangus.
    const jamTersisa = booking
        ? (new Date(`${String(booking.scheduled_date).slice(0, 10)}T${String(booking.scheduled_time || '00:00:00').slice(0, 8)}+07:00`).getTime() - Date.now()) / 3600000
        : 0;
    // Identitas kendaraan dari laporan inspeksi (kosong sampai inspektor mengisinya).
    const detailKendaraan = ([
        ['Merek & Model', [booking?.brand_name || booking?.report_brand, booking?.model_name || booking?.report_model].filter(Boolean).join(' ')],
        ['Varian', booking?.variant_name || booking?.report_variant],
        ['Tahun', booking?.report_year],
        ['Warna', booking?.report_color],
    ] as [string, any][]).filter(([, nilai]) => nilai !== null && nilai !== undefined && String(nilai).trim() !== '');

    // Jadwal ulang karena belum ada inspektor yang menerima tugas (refund_penuh dari server):
    // dana kembali 100% tanpa potongan, berapa pun sisa waktunya.
    const refundPenuh = !!booking?.refund_penuh;
    const berhakRefund = perluRekeningRefund && (refundPenuh || jamTersisa >= 24);
    const POTONGAN_ADMIN_PERSEN = refundPenuh ? 0 : 5;
    const hargaBayar = Number(booking?.inspection_price || 0);
    const nominalRefund = Math.round(hargaBayar * (100 - POTONGAN_ADMIN_PERSEN) / 100);
    const rp = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
    const rekeningLengkap = refundBank.bank_name.trim() && refundBank.bank_account_number.trim() && refundBank.bank_account_name.trim();

    useEffect(() => {
        if (booking?.my_review) {
            setReviewRating(booking.my_review.rating || 0);
            setReviewComment(booking.my_review.comment || "");
        }
    }, [booking?.my_review]);

    const submitReview = async () => {
        if (reviewRating < 1) return;
        setSubmittingReview(true);
        try {
            await api.post(`/bookings/${id}/review`, { rating: reviewRating, comment: reviewComment });
            toast.success("Terima kasih atas ulasan Anda!");
            const res = await api.get(`/bookings/${id}`);
            setBooking(res.data);
        } catch (e: any) {
            toast.error(e.response?.data?.message || "Gagal mengirim ulasan.");
        } finally {
            setSubmittingReview(false);
        }
    };

    useEffect(() => {
        const fetchBookingDetail = async () => {
            try {
                const response = await api.get(`/bookings/${id}`);
                setBooking(response.data);
            } catch (error) {
                console.error("Failed to fetch booking detail", error);
            } finally {
                setLoading(false);
            }
        };
        fetchBookingDetail();
    }, [id]);

    // Batas waktu pembayaran (payment_deadline dari server, WIB) + hitung mundur tiap 30 detik.
    const [sekarang, setSekarang] = useState(() => Date.now());
    useEffect(() => {
        const t = setInterval(() => setSekarang(Date.now()), 30000);
        return () => clearInterval(t);
    }, []);
    const perluBayar = !!booking && !['paid', 'refund_pending'].includes(booking.payment_status) && booking.status !== 'cancelled';
    const batasBayarMs = booking?.payment_deadline
        ? new Date(String(booking.payment_deadline).replace(' ', 'T') + '+07:00').getTime()
        : null;
    const sisaBayarMs = batasBayarMs !== null ? batasBayarMs - sekarang : null;
    const lewatBatasBayar = perluBayar && sisaBayarMs !== null && sisaBayarMs <= 0;
    const teksSisa = (ms: number) => {
        const menit = Math.ceil(ms / 60000);
        const jam = Math.floor(menit / 60);
        return jam > 0 ? `${jam} jam ${menit % 60} menit` : `${menit} menit`;
    };

    if (loading) {
        return (
            <CustomerLayout>
                <div className="flex flex-col items-center justify-center py-24">
                    <Loader2 className="h-12 w-12 text-blue-600 animate-spin mb-4" />
                    <p className="text-slate-500 font-medium">Memuat detail booking...</p>
                </div>
            </CustomerLayout>
        );
    }

    if (!booking) {
        return (
            <CustomerLayout>
                <div className="text-center py-24">
                    <h2 className="text-2xl font-bold text-slate-900">Booking tidak ditemukan</h2>
                    <Link to="/customer/booking">
                        <Button className="mt-4 bg-blue-600">Kembali ke Daftar</Button>
                    </Link>
                </div>
            </CustomerLayout>
        );
    }

    return (
        <CustomerLayout>
            <div className="max-w-4xl mx-auto">
                <Link to="/customer/booking" className="flex items-center text-slate-500 hover:text-blue-600 font-bold text-xs uppercase tracking-widest mb-6 group">
                    <ArrowLeft size={16} className="mr-2 group-hover:-translate-x-1 transition-transform" /> Kembali ke Daftar
                </Link>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className="text-xs font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-full uppercase tracking-widest">{booking.booking_number}</span>
                            <StatusBadge status={booking.status} paymentStatus={booking.payment_status ?? null} />
                            <PaymentBadge status={booking.payment_status} />
                        </div>
                        <h1 className="text-3xl font-black text-slate-900">{booking.brand_name || booking.category_name || 'Kendaraan'} {booking.model_name || ''}</h1>
                        <p className="text-sm text-slate-500 font-medium mt-1">
                            Dipesan pada {formatTanggalJam(booking.created_at, { weekday: true })}
                        </p>
                    </div>
                    {booking.status === 'completed' && (
                        <Link to={`/customer/booking/${id}/report`}>
                            <Button className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 h-auto py-3 px-6 rounded-xl shadow-lg shadow-blue-100 font-bold gap-2">
                                <FileText size={18} /> Lihat Hasil Inspeksi
                            </Button>
                        </Link>
                    )}
                </div>

                {/* Perlu jadwal ulang karena belum ada inspektor yang menerima tugas */}
                {booking.status === 'needs_reschedule' && booking.refund_penuh && (
                    <div className="mb-8 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
                        <Info size={18} className="mt-0.5 shrink-0" />
                        <div>
                            <p className="font-bold">Inspeksi perlu dijadwalkan ulang</p>
                            <p className="mt-0.5 opacity-90">
                                Belum ada inspektor yang dapat menerima tugas untuk jadwal ini. Admin akan mengusulkan jadwal baru.
                                Bila tidak berkenan, Anda dapat membatalkan booking dan dana dikembalikan penuh (100%).
                            </p>
                        </div>
                    </div>
                )}

                {/* Usulan jadwal ulang — perlu keputusan customer */}
                {hasPendingReschedule && (
                    <Card className="border-none shadow-sm rounded-3xl overflow-hidden mb-8 ring-2 ring-amber-300">
                        <CardHeader className="bg-amber-50 border-b border-amber-200 p-6">
                            <CardTitle className="text-lg flex items-center gap-2 text-amber-900">
                                <Clock className="text-amber-600" size={20} /> Usulan Jadwal Ulang
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-6 sm:p-8">
                            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                                Tim AutoVision mengusulkan perubahan jadwal inspeksi. Jadwal ini
                                <b> belum berlaku</b> sampai Anda menyetujuinya.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Jadwal Lama</p>
                                    <p className="font-bold text-slate-500 line-through">
                                        {formatTanggal(booking.scheduled_date)} &middot; {String(booking.scheduled_time || '').substring(0, 5)}
                                    </p>
                                </div>
                                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
                                    <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1">Jadwal Usulan</p>
                                    <p className="font-black text-amber-900">
                                        {formatTanggal(booking.pending_date)} &middot; {String(booking.pending_time || '').substring(0, 5)}
                                    </p>
                                </div>
                            </div>
                            {booking.reschedule_reason && (
                                <div className="flex items-start gap-2 rounded-2xl bg-slate-50 border border-slate-200 p-4 mb-6">
                                    <Info size={16} className="text-slate-400 mt-0.5 shrink-0" />
                                    <p className="text-sm text-slate-600">
                                        <span className="font-bold text-slate-700">Alasan: </span>{booking.reschedule_reason}
                                    </p>
                                </div>
                            )}
                            <div className="flex flex-col sm:flex-row gap-3">
                                <Button
                                    onClick={() => handleReschedule("accept")}
                                    disabled={reschedulingAs !== null}
                                    className="flex-1 bg-green-600 hover:bg-green-700 font-bold py-6 rounded-2xl flex items-center justify-center gap-2"
                                >
                                    {reschedulingAs === "accept"
                                        ? <Loader2 className="animate-spin" size={18} />
                                        : <><CheckCircle2 size={18} /> Setujui Jadwal Baru</>}
                                </Button>
                                <Button
                                    onClick={() => setIsDeclineOpen(true)}
                                    disabled={reschedulingAs !== null}
                                    variant="outline"
                                    className="flex-1 border-slate-300 text-slate-700 hover:bg-slate-50 font-bold py-6 rounded-2xl flex items-center justify-center gap-2"
                                >
                                    <XCircle size={18} /> Tolak
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Status pengembalian dana */}
                {booking.refund && (
                    <Card className="border-none shadow-sm rounded-3xl overflow-hidden mb-8">
                        <CardHeader className="bg-slate-50/50 border-b p-6">
                            <CardTitle className="text-lg flex items-center gap-2">
                                <ShieldCheck className="text-blue-600" size={20} /> Status Pengembalian Dana
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-6 sm:p-8">
                            {(() => {
                                const rf = booking.refund;
                                const meta: Record<string, { label: string; cls: string; desc: string }> = {
                                    pending: { label: "Menunggu Diproses", cls: "bg-amber-50 text-amber-700 ring-amber-200", desc: "Permintaan Anda sudah kami terima dan sedang menunggu antrean verifikasi." },
                                    processing: { label: "Sedang Diproses", cls: "bg-blue-50 text-blue-700 ring-blue-200", desc: "Tim kami sedang memproses transfer dana Anda." },
                                    completed: { label: "Selesai", cls: "bg-green-50 text-green-700 ring-green-200", desc: "Dana sudah kami transfer. Cek rekening Anda dalam 1x24 jam." },
                                    rejected: { label: "Ditolak", cls: "bg-red-50 text-red-700 ring-red-200", desc: "Permintaan refund tidak dapat disetujui." },
                                    not_eligible: { label: "Tidak Berhak Refund", cls: "bg-slate-100 text-slate-600 ring-slate-200", desc: "Pembatalan dilakukan di luar batas waktu yang diatur dalam S&K." },
                                };
                                const m = meta[rf.status] || meta.pending;
                                return (
                                    <>
                                        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                                            <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ring-1 ${m.cls}`}>
                                                {m.label}
                                            </span>
                                            <p className="text-2xl font-black text-slate-900">
                                                {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(rf.refund_amount)}
                                            </p>
                                        </div>
                                        <p className="text-sm text-slate-600 leading-relaxed mb-4">{m.desc}</p>
                                        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1">
                                            <p className="text-xs text-slate-500">{rf.policy_note}</p>
                                            {rf.bank_account_number && (
                                                <p className="text-xs text-slate-600">
                                                    <span className="font-bold">Rekening tujuan: </span>
                                                    {rf.bank_name} {rf.bank_account_number} a.n. {rf.bank_account_name}
                                                </p>
                                            )}
                                            {rf.admin_note && (
                                                <p className="text-xs text-slate-600">
                                                    <span className="font-bold">Catatan: </span>{rf.admin_note}
                                                </p>
                                            )}
                                        </div>
                                        {!rf.bank_account_number && ['pending', 'processing'].includes(rf.status) && (
                                            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                                                <p className="text-sm font-bold text-amber-900">Lengkapi rekening tujuan pengembalian dana</p>
                                                <p className="text-xs text-amber-800 leading-relaxed">
                                                    Dana baru bisa kami transfer setelah rekening tujuan diisi.
                                                </p>
                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                                    <Input
                                                        placeholder="Nama bank (mis. BCA)"
                                                        className="rounded-xl bg-white"
                                                        maxLength={60}
                                                        value={rekeningSusulan.bank_name}
                                                        onChange={(e) => setRekeningSusulan({ ...rekeningSusulan, bank_name: e.target.value })}
                                                    />
                                                    <Input
                                                        placeholder="Nomor rekening"
                                                        className="rounded-xl bg-white"
                                                        maxLength={40}
                                                        value={rekeningSusulan.bank_account_number}
                                                        onChange={(e) => setRekeningSusulan({ ...rekeningSusulan, bank_account_number: e.target.value })}
                                                    />
                                                    <Input
                                                        placeholder="Nama pemilik rekening"
                                                        className="rounded-xl bg-white"
                                                        maxLength={100}
                                                        value={rekeningSusulan.bank_account_name}
                                                        onChange={(e) => setRekeningSusulan({ ...rekeningSusulan, bank_account_name: e.target.value })}
                                                    />
                                                </div>
                                                <Button
                                                    onClick={simpanRekeningRefund}
                                                    disabled={savingRekening || !rekeningSusulan.bank_name.trim() || !rekeningSusulan.bank_account_number.trim() || !rekeningSusulan.bank_account_name.trim()}
                                                    className="rounded-xl bg-amber-600 hover:bg-amber-700"
                                                >
                                                    {savingRekening ? "Menyimpan..." : "Simpan Rekening"}
                                                </Button>
                                            </div>
                                        )}
                                    </>
                                );
                            })()}
                        </CardContent>
                    </Card>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-8">
                        {/* Car Details */}
                        <Card className="border-none shadow-sm rounded-3xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b p-6">
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <Car className="text-blue-600" size={20} /> Paket Inspeksi
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8">
                                <div className="grid grid-cols-2 gap-8">
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Paket</p>
                                        <p className="font-bold text-slate-900">{booking.category_name || 'Kendaraan'}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Jenis</p>
                                        <p className="font-bold text-slate-900 capitalize">{booking.vehicle_type || '-'}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Harga Inspeksi</p>
                                        <p className="font-bold text-slate-900">{booking.inspection_price ? `Rp ${Number(booking.inspection_price).toLocaleString('id-ID')}` : '-'}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Plat Nomor</p>
                                        <p className="font-bold text-slate-900 uppercase">{booking.plate_number || '—'}</p>
                                    </div>
                                    {/* Identitas kendaraan dicatat inspektor (sesuai STNK) saat pemeriksaan */}
                                    {detailKendaraan.map(([label, nilai]) => (
                                        <div key={label}>
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">{label}</p>
                                            <p className="font-bold text-slate-900">{nilai}</p>
                                        </div>
                                    ))}
                                </div>
                                {detailKendaraan.length === 0 && (
                                    <p className="mt-6 text-xs text-slate-400 bg-slate-50 rounded-xl p-3">
                                        Detail kendaraan (merek, model, varian, tahun, warna) akan dilengkapi oleh inspektor saat pemeriksaan, dan tampil di laporan hasil inspeksi.
                                    </p>
                                )}
                            </CardContent>
                        </Card>

                        {/* Inspection Info */}
                        <Card className="border-none shadow-sm rounded-3xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b p-6">
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <ShieldCheck className="text-blue-600" size={20} /> Informasi Inspeksi
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-8 space-y-6">
                                <div className="flex items-start gap-4">
                                    <div className="bg-blue-50 p-3 rounded-2xl text-blue-600">
                                        <Calendar size={20} />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Jadwal Inspeksi</p>
                                        <p className="font-bold text-slate-900 text-lg">
                                            {formatTanggal(booking.scheduled_date, { weekday: true })}
                                        </p>
                                        <p className="text-sm text-slate-500 font-medium">Jam {formatJam(booking.scheduled_time)}</p>
                                    </div>
                                </div>

                                <div className="flex items-start gap-4">
                                    <div className="bg-blue-50 p-3 rounded-2xl text-blue-600">
                                        <MapPin size={20} />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Lokasi Inspeksi</p>
                                        <p className="font-bold text-slate-900 text-lg">{booking.city_name}</p>
                                        <p className="text-sm text-slate-500 font-medium max-w-sm">{booking.address || 'Alamat tidak tersedia'}</p>
                                    </div>
                                </div>

                                {booking.notes && (
                                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2">
                                            <Info size={14} /> Catatan Tambahan
                                        </p>
                                        <p className="text-sm text-slate-600 italic leading-relaxed">"{booking.notes}"</p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    <div className="space-y-8">
                        {/* Price Summary */}
                        <Card className="border-none shadow-xl shadow-blue-100/50 bg-blue-600 text-white rounded-3xl overflow-hidden">
                            <CardContent className="p-8">
                                <p className="text-blue-100 text-[10px] font-black uppercase tracking-widest mb-2">Total Pembayaran</p>
                                <h2 className="text-3xl font-black mb-1">
                                    {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(booking.inspection_price)}
                                </h2>
                                <p className="text-blue-100 text-[10px] font-medium opacity-80 mb-6">Sudah termasuk biaya layanan & laporan.</p>
                                <Separator className="bg-white/20 mb-6" />

                                {/* Rincian status pembayaran */}
                                <div className="bg-white/10 rounded-2xl p-4 mb-4 space-y-2 text-sm">
                                    {/* flex-wrap: label status yang panjang (mis. "Pembayaran Kedaluwarsa") turun ke baris berikutnya, tidak keluar kartu */}
                                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                                        <span className="text-blue-100 flex items-center gap-2"><CreditCard size={14} /> Status</span>
                                        <PaymentBadge status={booking.payment_status} className="max-w-full whitespace-normal" />
                                    </div>
                                    {labelMetodeBayar(booking.payment_type) && (
                                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                            <span className="text-blue-100 whitespace-nowrap">Metode</span>
                                            <span className="font-bold text-right">{labelMetodeBayar(booking.payment_type)}</span>
                                        </div>
                                    )}
                                    {booking.midtrans_order_id && (
                                        <div>
                                            <span className="text-blue-100 block">No. Order</span>
                                            <span className="font-mono text-xs break-all">{booking.midtrans_order_id}</span>
                                        </div>
                                    )}
                                    {perluBayar && booking.payment_deadline && (
                                        <div>
                                            <span className="text-blue-100 block">Bayar sebelum</span>
                                            <span className="font-bold">{formatTanggalJam(booking.payment_deadline, { short: true })}</span>
                                        </div>
                                    )}
                                    {perluBayar && (
                                        <p className={`text-[11px] leading-relaxed pt-1 ${lewatBatasBayar ? 'text-amber-200 font-bold' : 'text-white/80'}`}>
                                            {lewatBatasBayar
                                                ? 'Batas waktu pembayaran sudah lewat. Booking akan dibatalkan otomatis.'
                                                : sisaBayarMs !== null
                                                    ? `Sisa waktu pembayaran ${teksSisa(sisaBayarMs)}. Jika belum dibayar sampai batas tersebut, booking dibatalkan otomatis.`
                                                    : 'Inspeksi baru dapat dijadwalkan ke inspektor setelah pembayaran lunas.'}
                                        </p>
                                    )}
                                </div>

                                {booking.payment_status === 'paid' ? (
                                    <div className="bg-green-500/20 text-green-100 border border-green-400/30 rounded-2xl py-3 px-4 text-center font-bold text-sm flex items-center justify-center gap-2">
                                        <CheckCircle2 size={16} /> Lunas (Paid)
                                    </div>
                                ) : booking.status !== 'cancelled' ? (
                                    <>
                                        <Button 
                                            onClick={handlePayment} 
                                            disabled={isProcessing || lewatBatasBayar} 
                                            className="w-full bg-white hover:bg-slate-100 text-blue-600 font-bold py-6 rounded-2xl flex items-center justify-center gap-2"
                                        >
                                            {isProcessing ? <Loader2 className="animate-spin text-blue-600" size={18} /> : "Bayar Sekarang"}
                                        </Button>
                                        <Button
                                            onClick={refreshPaymentStatus}
                                            disabled={isCheckingPayment}
                                            variant="outline"
                                            className="w-full mt-3 bg-transparent border-white/40 text-white hover:bg-white/10 font-bold py-5 rounded-2xl flex items-center justify-center gap-2"
                                        >
                                            {isCheckingPayment ? <Loader2 className="animate-spin" size={18} /> : "Cek Status Pembayaran"}
                                        </Button>
                                        <p className="text-[11px] text-white/70 mt-2 text-center leading-relaxed">
                                            Sudah bayar via VA/QRIS? Klik "Cek Status Pembayaran" untuk memperbarui.
                                        </p>
                                        {sandbox && (
                                            <Button
                                                onClick={handleSimulatePayment}
                                                disabled={isSimulating}
                                                className="w-full mt-3 bg-amber-400 hover:bg-amber-300 text-amber-950 font-bold py-5 rounded-2xl flex items-center justify-center gap-2"
                                            >
                                                {isSimulating ? <Loader2 className="animate-spin" size={18} /> : "Simulasi Bayar (Sandbox)"}
                                            </Button>
                                        )}
                                    </>
                                ) : (
                                    <div className="bg-red-500/20 text-red-100 border border-red-400/30 rounded-2xl py-3 px-4 text-center font-bold text-sm">
                                        Dibatalkan
                                    </div>
                                )}

                                {canCancel && (
                                    <Button
                                        onClick={() => setIsCancelOpen(true)}
                                        variant="ghost"
                                        className="w-full mt-3 text-blue-100 hover:text-white hover:bg-white/10 font-bold py-5 rounded-2xl flex items-center justify-center gap-2"
                                    >
                                        <XCircle size={16} /> Batalkan Booking
                                    </Button>
                                )}
                            </CardContent>
                        </Card>

                        {/* Inspector Info */}
                        <Card className="border-none shadow-sm rounded-3xl overflow-hidden">
                            <CardHeader className="p-6 border-b">
                                <CardTitle className="text-sm font-bold uppercase tracking-widest text-slate-400">Inspektor Bertugas</CardTitle>
                            </CardHeader>
                            <CardContent className="p-6">
                                {booking.inspector_name ? (
                                    <div className="flex items-center gap-4">
                                        <div className="h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                                            <User size={24} />
                                        </div>
                                        <div className="flex-1">
                                            <h4 className="font-bold text-slate-900">{booking.inspector_name}</h4>
                                            <p className="text-xs text-slate-500 font-medium">
                                                {booking.inspector_avg_rating
                                                    ? <>⭐ {booking.inspector_avg_rating} <span className="text-slate-400">({booking.inspector_review_count} ulasan)</span></>
                                                    : 'Professional Inspector'}
                                            </p>
                                        </div>
                                        <Link to={`/customer/chat?userId=${booking.inspector_id}`}>
                                            <Button variant="outline" size="icon" className="rounded-xl border-blue-100 text-blue-600">
                                                <MessageSquare size={18} />
                                            </Button>
                                        </Link>
                                    </div>
                                ) : (
                                    <div className="text-center py-4">
                                        <p className="text-sm text-slate-400 font-medium italic">Inspektor belum ditugaskan</p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {booking.status === 'completed' && booking.inspector_name && (
                            <Card className="border-none shadow-sm rounded-3xl overflow-hidden">
                                <CardHeader className="bg-slate-50/50 border-b p-6">
                                    <CardTitle className="text-sm font-bold uppercase tracking-widest text-slate-400">
                                        {booking.my_review ? 'Ulasan Anda' : 'Beri Ulasan Inspektor'}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="p-6">
                                    <div className="flex items-center gap-1 mb-3">
                                        {[1, 2, 3, 4, 5].map((n) => (
                                            <button
                                                key={n}
                                                type="button"
                                                disabled={submittingReview}
                                                onClick={() => setReviewRating(n)}
                                                className={`text-3xl leading-none transition-transform hover:scale-110 ${n <= reviewRating ? 'text-amber-400' : 'text-slate-200'}`}
                                            >★</button>
                                        ))}
                                    </div>
                                    <textarea
                                        value={reviewComment}
                                        onChange={(e) => setReviewComment(e.target.value)}
                                        placeholder="Bagikan pengalaman Anda (opsional)…"
                                        maxLength={500}
                                        disabled={submittingReview}
                                        className="w-full rounded-xl border border-slate-200 p-3 text-sm min-h-[80px] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                    />
                                    <Button
                                        onClick={submitReview}
                                        disabled={submittingReview || reviewRating < 1}
                                        className="mt-3 w-full rounded-xl bg-blue-600 hover:bg-blue-700"
                                    >
                                        {submittingReview ? 'Menyimpan…' : booking.my_review ? 'Perbarui Ulasan' : 'Kirim Ulasan'}
                                    </Button>
                                </CardContent>
                            </Card>
                        )}

                        <div className="bg-slate-100/50 p-6 rounded-3xl border-2 border-dashed border-slate-200 text-center">
                            <Clock size={32} className="mx-auto text-slate-300 mb-3" />
                            <h4 className="text-sm font-bold text-slate-700 mb-1">Riwayat Status</h4>
                            <p className="text-xs text-slate-500 mb-4">
                                Booking dibuat: {formatTanggalJam(booking.created_at, { short: true })}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Dialog Konfirmasi Pembatalan */}
            <Dialog open={isCancelOpen} onOpenChange={setIsCancelOpen}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-black flex items-center gap-2 text-red-600">
                            <XCircle size={22} /> Batalkan Booking?
                        </DialogTitle>
                        <DialogDescription className="text-slate-500 pt-2">
                            Booking <span className="font-bold text-slate-700">{booking?.booking_number}</span> akan dibatalkan dan
                            tidak dapat dikembalikan. Inspektor yang bertugas juga akan diberi tahu.
                        </DialogDescription>
                    </DialogHeader>

                    {/* Rincian pengembalian dana untuk booking yang sudah dibayar */}
                    {perluRekeningRefund && (
                        berhakRefund ? (
                            <div className="rounded-2xl border border-green-200 bg-green-50 p-4 space-y-3">
                                <p className="text-sm font-bold text-green-900">
                                    Dana {rp(nominalRefund)} akan dikembalikan.
                                </p>
                                <div className="rounded-xl bg-white/70 border border-green-200 p-3 text-xs text-green-900 space-y-1">
                                    <div className="flex justify-between"><span>Total dibayar</span><span>{rp(hargaBayar)}</span></div>
                                    {POTONGAN_ADMIN_PERSEN > 0 && (
                                        <div className="flex justify-between"><span>Biaya administrasi {POTONGAN_ADMIN_PERSEN}%</span><span>&minus; {rp(hargaBayar - nominalRefund)}</span></div>
                                    )}
                                    <div className="flex justify-between font-bold border-t border-green-200 pt-1"><span>Dana dikembalikan</span><span>{rp(nominalRefund)}</span></div>
                                </div>
                                <p className="text-xs text-green-800 leading-relaxed">
                                    {refundPenuh ? (
                                        <>Belum ada inspektor yang dapat menerima tugas sebelum jadwal, sehingga dana dikembalikan
                                        penuh tanpa potongan. Dana ditransfer manual dalam 1&ndash;3 hari kerja ke rekening berikut.</>
                                    ) : (
                                        <>Pembatalan lebih dari 24 jam sebelum jadwal. Biaya administrasi menutup biaya payment gateway
                                        dan transfer. Dana ditransfer manual dalam 1&ndash;3 hari kerja ke rekening berikut.</>
                                    )}
                                </p>
                                <div className="grid grid-cols-1 gap-2">
                                    <Input
                                        placeholder="Nama bank (mis. BCA)"
                                        className="rounded-xl bg-white"
                                        maxLength={60}
                                        value={refundBank.bank_name}
                                        onChange={(e) => setRefundBank({ ...refundBank, bank_name: e.target.value })}
                                    />
                                    <Input
                                        placeholder="Nomor rekening"
                                        className="rounded-xl bg-white"
                                        maxLength={40}
                                        value={refundBank.bank_account_number}
                                        onChange={(e) => setRefundBank({ ...refundBank, bank_account_number: e.target.value })}
                                    />
                                    <Input
                                        placeholder="Nama pemilik rekening"
                                        className="rounded-xl bg-white"
                                        maxLength={100}
                                        value={refundBank.bank_account_name}
                                        onChange={(e) => setRefundBank({ ...refundBank, bank_account_name: e.target.value })}
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
                                <p className="text-sm font-bold text-red-900 mb-1">Dana tidak dapat dikembalikan</p>
                                <p className="text-xs text-red-800 leading-relaxed">
                                    Pembatalan dilakukan kurang dari 24 jam sebelum jadwal inspeksi.
                                    Sesuai Syarat &amp; Ketentuan, pembayaran hangus.
                                </p>
                            </div>
                        )
                    )}

                    <div className="space-y-2 py-2">
                        <label className="text-sm font-bold text-slate-700">Alasan pembatalan (opsional)</label>
                        <Textarea
                            placeholder="Mis. Mobil sudah terjual, jadwal berubah, dll."
                            className="rounded-xl bg-slate-50 border-slate-200 min-h-[90px]"
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                        />
                    </div>

                    <DialogFooter className="flex gap-2 sm:gap-2">
                        <Button
                            variant="outline"
                            className="flex-1 rounded-xl"
                            onClick={() => setIsCancelOpen(false)}
                            disabled={isCancelling}
                        >
                            Kembali
                        </Button>
                        <Button
                            className="flex-1 bg-red-600 hover:bg-red-700 rounded-xl font-bold flex items-center justify-center gap-2"
                            onClick={handleCancel}
                            disabled={isCancelling || (berhakRefund && !rekeningLengkap)}
                        >
                            {isCancelling ? <Loader2 className="animate-spin" size={16} /> : <XCircle size={16} />}
                            {isCancelling ? "Memproses..." : "Ya, Batalkan"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Tolak usulan jadwal ulang */}
            <Dialog open={isDeclineOpen} onOpenChange={(o) => !reschedulingAs && setIsDeclineOpen(o)}>
                <DialogContent className="rounded-3xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-slate-900">
                            <XCircle size={22} className="text-amber-600" /> Tolak Jadwal Usulan?
                        </DialogTitle>
                        <DialogDescription className="text-slate-500 pt-1">
                            Booking Anda tidak dibatalkan. Tim kami akan mengusulkan jadwal pengganti.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-2">
                        <label className="text-xs font-bold text-slate-600 uppercase tracking-widest">
                            Alasan / Preferensi Jadwal (opsional)
                        </label>
                        <Textarea
                            value={declineReason}
                            onChange={(e) => setDeclineReason(e.target.value)}
                            placeholder="Contoh: hari itu saya di luar kota, bisanya setelah tanggal 20 sore."
                            className="mt-2 rounded-xl"
                            maxLength={255}
                        />
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            className="flex-1 rounded-xl font-bold"
                            onClick={() => setIsDeclineOpen(false)}
                            disabled={reschedulingAs !== null}
                        >
                            Kembali
                        </Button>
                        <Button
                            className="flex-1 bg-amber-600 hover:bg-amber-700 rounded-xl font-bold flex items-center justify-center gap-2"
                            onClick={() => handleReschedule("decline")}
                            disabled={reschedulingAs !== null}
                        >
                            {reschedulingAs === "decline" ? <Loader2 className="animate-spin" size={16} /> : <XCircle size={16} />}
                            {reschedulingAs === "decline" ? "Memproses..." : "Ya, Tolak"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </CustomerLayout>
    );
}
