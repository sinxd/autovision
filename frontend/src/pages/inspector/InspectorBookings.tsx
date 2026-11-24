import InspectorLayout from "@/components/layout/InspectorLayout";
import { formatTanggal } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { useSandbox } from "@/context/SandboxContext";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { KeteranganBatasInspeksi, KeteranganBatasPenugasan } from "@/components/shared/BatasWaktuInspeksi";
import { MapPin, Calendar, Car, ArrowRight, Play, CheckCircle2, Loader2, Phone } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import api from "@/lib/api";
import { toast } from "sonner";

// Ubah nomor lokal (mis. 0812..) menjadi format internasional untuk wa.me
const waNumber = (phone: string) => {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (!d.startsWith("62")) d = "62" + d;
  return d;
};

export default function InspectorBookings() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [filter, setFilter] = useState<'perlu' | 'semua' | 'selesai'>('perlu'); // #31 default: yang perlu diinspeksi

  // #33 boleh mulai bila hari ini dekat jadwal (H-1 s/d H+1)
  // Mode sandbox: inspeksi boleh dimulai kapan saja (uji coba & screenshot).
  const { sandbox } = useSandbox();
  const canStart = (b: any) => {
    if (sandbox || !b.scheduled_date) return true;
    const toDay = (d: any) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
    const diff = Math.round((toDay(b.scheduled_date) - toDay(new Date())) / 86400000);
    return diff === 0; // hanya boleh mulai TEPAT di tanggal inspeksi
  };
  // Jadwal sudah terlewat (tanggal inspeksi < hari ini) dan belum selesai
  const isPast = (b: any) => {
    if (sandbox || !b.scheduled_date) return false;
    const toDay = (d: any) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
    const diff = Math.round((toDay(b.scheduled_date) - toDay(new Date())) / 86400000);
    return diff < 0;
  };

  const loadBookings = async () => {
    try {
      const response = await api.get('/bookings');
      setBookings(response.data);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { loadBookings(); }, []);

  const acceptJob = async (id: number) => {
    setBusyId(id);
    try {
      await api.put(`/bookings/${id}/accept`);
      toast.success("Tugas diterima. Status menjadi Terkonfirmasi.");
      await loadBookings();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal menerima tugas.");
    } finally { setBusyId(null); }
  };

  const rejectJob = async (id: number) => {
    const ok = await confirmDialog({ title: "Tolak Tugas", description: "Tolak tugas ini? Booking akan dikembalikan agar admin menugaskan inspektor lain.", confirmText: "Tolak Tugas", destructive: true });
    if (!ok) return;
    setBusyId(id);
    try {
      await api.put(`/bookings/${id}/reject`);
      toast.success("Tugas ditolak.");
      await loadBookings();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal menolak tugas.");
    } finally { setBusyId(null); }
  };

  const [issueBookingId, setIssueBookingId] = useState<number | null>(null);
  const [issueReason, setIssueReason] = useState("");
  const reportIssue = (id: number) => {
    setIssueReason("");
    setIssueBookingId(id);
  };
  const confirmReportIssue = async () => {
    const reason = issueReason.trim();
    if (!reason || issueBookingId === null) return;
    const id = issueBookingId;
    setBusyId(id);
    try {
      await api.put(`/bookings/${id}/report-issue`, { reason });
      toast.success("Kendala dilaporkan. Admin akan menjadwalkan ulang / membatalkan.");
      setIssueBookingId(null);
      setIssueReason("");
      await loadBookings();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal melaporkan kendala.");
    } finally { setBusyId(null); }
  };

  const startInspection = async (id: number) => {
    setBusyId(id);
    try {
      await api.put(`/bookings/${id}/start`);
      navigate(`/inspector/inspection/${id}`);
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal memulai inspeksi.");
      setBusyId(null);
    }
  };

  return (
    <InspectorLayout>
      <PageHeader
        title="Daftar Booking Saya"
        subtitle="Kelola pesanan inspeksi yang ditugaskan kepada Anda."
      />

      {/* #31 Filter default: yang perlu diinspeksi */}
      <div className="flex gap-2 mb-6">
        {([['perlu', 'Perlu Diinspeksi'], ['semua', 'Semua'], ['selesai', 'Selesai']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-4 py-2 rounded-full text-sm font-bold transition-all ${filter === key ? 'bg-blue-600 text-white shadow' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
        {isLoading ? (
          <div className="col-span-full py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
        ) : (() => {
          const visible = bookings.filter((b) => {
            if (filter === 'selesai') return b.status === 'completed';
            if (filter === 'perlu') return ['pending', 'confirmed', 'in_progress', 'pending_review'].includes(b.status);
            return true; // semua
          });
          if (visible.length === 0) {
            return <div className="col-span-full py-20 text-center text-slate-400 font-medium">Tidak ada booking pada filter ini.</div>;
          }
          return visible.map((b) => (
          <Card key={b.id} className="border-none shadow-xl shadow-slate-200/50 rounded-3xl overflow-hidden flex flex-col group hover:shadow-2xl transition-all duration-300">
            <div className="p-8 flex-1">
              <div className="flex justify-between items-center mb-6">
                <span className="text-[10px] font-black tracking-widest text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100 uppercase">Order #{b.booking_number}</span>
                <StatusBadge status={b.status} />
              </div>
              {/* Batas 24 jam pengiriman laporan (sisa waktu / terlambat) */}
              <KeteranganBatasInspeksi b={b} className="block -mt-4 mb-5 text-right" />

              <div className="flex items-center gap-5 mb-8">
                <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-500 group-hover:bg-blue-600 group-hover:text-white transition-colors duration-500">
                  <Car size={32} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-900 group-hover:text-blue-600 transition-colors uppercase leading-tight">{b.brand_name || b.category_name || 'Kendaraan'}</h3>
                  <p className="text-sm font-bold text-slate-500">{b.model_name || 'Detail oleh inspektor'}{b.report_year ? ` (${b.report_year})` : ''}</p>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="flex items-center gap-3 text-sm font-bold text-slate-600 underline decoration-slate-200 decoration-2 underline-offset-4">
                  <MapPin size={18} className="text-blue-500" />
                  <span>{b.city_name}</span>
                </div>
                <div className="flex items-center gap-3 text-sm font-bold text-slate-600 underline decoration-slate-200 decoration-2 underline-offset-4">
                  <Calendar size={18} className="text-blue-500" />
                  <span>{formatTanggal(b.scheduled_date)}{b.scheduled_time ? ` • ${String(b.scheduled_time).substring(0,5)} WIB` : ''}</span>
                </div>
                <div className="flex items-center gap-3 text-sm font-bold text-slate-600">
                  <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden">
                    {b.customer_avatar ? (
                      <img src={b.customer_avatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[10px] text-slate-500">{b.customer_name?.charAt(0)}</span>
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">Customer</p>
                    <p className="text-slate-700">{b.customer_name}</p>
                  </div>
                  <Link to={`/inspector/chat?userId=${b.customer_id}`}>
                    <Button variant="outline" size="sm" className="rounded-full h-8 px-3 border-blue-100 text-blue-600 hover:bg-blue-50">
                      Chat
                    </Button>
                  </Link>
                </div>
                {(b.contact_phone || b.customer_phone) && (
                  <a
                    href={`https://wa.me/${waNumber(b.contact_phone || b.customer_phone)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 text-sm font-bold text-green-600 hover:text-green-700"
                  >
                    <Phone size={18} className="text-green-500" />
                    <span className="flex-1">{b.contact_phone || b.customer_phone}</span>
                    <span className="text-[10px] uppercase tracking-wider bg-green-50 text-green-600 px-2 py-1 rounded-full">WhatsApp</span>
                  </a>
                )}
              </div>
            </div>

            <div className="bg-slate-50 p-6 border-t border-slate-100 mt-auto">
              {b.status === 'cancelled' ? (
                <Button disabled variant="outline" className="w-full rounded-2xl font-bold gap-2 opacity-60">
                  Dibatalkan
                </Button>
              ) : b.status === 'completed' ? (
                <Link to={`/inspector/inspection/${b.id}`}>
                  <Button variant="outline" className="w-full rounded-2xl border-green-200 bg-green-50 text-green-700 hover:bg-green-100 font-bold gap-2">
                    <CheckCircle2 size={18} /> Lihat Laporan Inspeksi
                  </Button>
                </Link>
              ) : b.status === 'pending_review' ? (
                <Link to={`/inspector/inspection/${b.id}`}>
                  <Button variant="outline" className="w-full rounded-2xl border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 font-bold gap-2">
                    Menunggu Verifikasi Admin · Lihat
                  </Button>
                </Link>
              ) : !b.inspector_accepted ? (
                // Ditugaskan tapi belum diterima -> Terima / Tolak (dengan batas waktu respons)
                <div>
                <KeteranganBatasPenugasan b={b} untuk="inspektor" className="block mb-3 text-center" />
                <div className="flex gap-3">
                  <Button
                    onClick={() => rejectJob(b.id)}
                    disabled={busyId === b.id}
                    variant="outline"
                    className="flex-1 rounded-2xl border-red-200 text-red-600 hover:bg-red-50 font-bold"
                  >
                    Tolak
                  </Button>
                  <Button
                    onClick={() => acceptJob(b.id)}
                    disabled={busyId === b.id}
                    className="flex-1 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 rounded-2xl font-bold gap-2"
                  >
                    {busyId === b.id ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />} Terima Tugas
                  </Button>
                </div>
                </div>
              ) : b.status === 'in_progress' ? (
                // Sudah dimulai -> lanjutkan mengisi
                <Link to={`/inspector/inspection/${b.id}`}>
                  <Button className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 rounded-2xl font-bold py-6 shadow-xl shadow-blue-100 gap-2">
                    Lanjutkan Inspeksi <Play size={18} fill="currentColor" />
                  </Button>
                </Link>
              ) : b.status === 'needs_reschedule' ? (
                <Button disabled variant="outline" className="w-full rounded-2xl border-amber-200 bg-amber-50 text-amber-700 font-bold gap-2">
                  Menunggu Admin Menjadwalkan Ulang
                </Button>
              ) : isPast(b) ? (
                <Button
                  onClick={() => reportIssue(b.id)}
                  disabled={busyId === b.id}
                  className="w-full bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 rounded-2xl font-bold py-6 gap-2"
                >
                  Jadwal Terlewat — Minta Jadwal Ulang
                </Button>
              ) : !canStart(b) ? (
                <Button disabled className="w-full bg-slate-100 text-slate-400 rounded-2xl font-bold py-6 gap-2 cursor-not-allowed">
                  Mulai pada {formatTanggal(b.scheduled_date)}
                </Button>
              ) : (
                // Diterima & terkonfirmasi -> Mulai Inspeksi (set in_progress lalu buka form)
                <>
                  <Button
                    onClick={() => startInspection(b.id)}
                    disabled={busyId === b.id}
                    className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 rounded-2xl font-bold py-6 shadow-xl shadow-blue-100 gap-2"
                  >
                    {busyId === b.id ? <Loader2 size={18} className="animate-spin" /> : <>Mulai Inspeksi <Play size={18} fill="currentColor" /></>}
                  </Button>
                  <p className="mt-2 text-center text-[11px] text-slate-400">Setelah dimulai, laporan wajib dikirim ke admin dalam 24 jam.</p>
                </>
              )}
              {!!b.inspector_accepted && !['completed', 'cancelled', 'pending_review', 'needs_reschedule'].includes(b.status) && (
                <button
                  type="button"
                  onClick={() => reportIssue(b.id)}
                  disabled={busyId === b.id}
                  className="mt-2 w-full text-xs font-bold text-red-500 hover:text-red-600 disabled:opacity-50"
                >
                  Lapor Kendala / Minta Jadwal Ulang
                </button>
              )}
            </div>
          </Card>
          ));
        })()}
      </div>
      <Dialog open={issueBookingId !== null} onOpenChange={(o) => { if (!o) setIssueBookingId(null); }}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-rose-600">Lapor Kendala / Minta Jadwal Ulang</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-1">
            <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Alasan Kendala</Label>
            <Textarea
              autoFocus
              value={issueReason}
              onChange={(e) => setIssueReason(e.target.value)}
              placeholder="Mis. kendaraan tidak ada di lokasi, customer tidak di tempat, cuaca buruk…"
              className="rounded-xl min-h-[110px]"
            />
            <p className="text-[11px] text-slate-400">Admin akan menindaklanjuti: menjadwalkan ulang atau membatalkan.</p>
          </div>
          <DialogFooter className="flex gap-2 sm:gap-2">
            <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setIssueBookingId(null)}>Batal</Button>
            <Button className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-700" onClick={confirmReportIssue} disabled={!issueReason.trim() || busyId === issueBookingId}>
              Kirim Laporan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </InspectorLayout>
  );
}
