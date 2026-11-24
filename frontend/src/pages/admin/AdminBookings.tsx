import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge, PaymentBadge, labelMetodeBayar } from "@/components/shared/StatusBadge";
import { KeteranganBatasInspeksi, KeteranganBatasPenugasan } from "@/components/shared/BatasWaktuInspeksi";
import { Button } from "@/components/ui/button";
import {
    UserPlus, MapPin, Loader2, Phone, Car, Clock, ShieldCheck, XCircle, FileText,
    ArrowLeft, User, Mail, CreditCard, AlertTriangle, ExternalLink, Star, Info, CalendarClock, Images, Download,
    Trash2, FlaskConical
} from "lucide-react";
import { useState, useEffect, useMemo, type ReactNode, type FormEvent, type MouseEvent as ReactMouseEvent } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { cn, formatTanggal, formatTanggalJam, formatJam } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select";
import { toast } from "sonner";
import { useSandbox } from "@/context/SandboxContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import api from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MediaLightbox, MediaThumb } from "@/components/shared/MediaLightbox";
import { InputTanggal } from "@/components/shared/InputTanggal";
import { kumpulkanMediaInspeksi } from "@/lib/mediaInspeksi";

// Nama kendaraan untuk tampilan & pencarian: merek/model dari booking, bila kosong
// diambil dari laporan inspeksi (mis. paket "Motor Sport" -> "Yamaha R25"), lalu nama paket.
const namaKendaraan = (b: any) => {
  if (b.brand_name || b.model_name) return `${b.brand_name || ''} ${b.model_name || ''}`.trim();
  if (b.report_brand || b.report_model) return `${b.report_brand || ''} ${b.report_model || ''}`.trim();
  return b.category_name || 'Kendaraan';
};

const rupiah = (n: any) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);

// Nomor HP lokal (08xx) -> tautan WhatsApp (628xx).
const linkWhatsApp = (hp?: string | null) => {
  const angka = String(hp || '').replace(/\D/g, '');
  if (!angka) return null;
  return `https://wa.me/${angka.startsWith('0') ? '62' + angka.slice(1) : angka}`;
};

// ── Langkah berikutnya untuk setiap booking ──
// Satu label yang menjelaskan posisi booking & apa yang perlu dilakukan (dan oleh siapa),
// supaya admin tidak perlu menebak dari kombinasi status booking + status bayar + inspektor.
type Langkah = 'bayar' | 'tugaskan' | 'respons' | 'jadwal_ulang' | 'konfirmasi_jadwal' | 'terjadwal'
  | 'berlangsung' | 'terlambat' | 'verifikasi' | 'selesai' | 'batal';
const langkahOf = (b: any): Langkah => {
  if (b.status === 'cancelled') return 'batal';
  if (b.status === 'completed') return 'selesai';
  if (b.status === 'pending_review') return 'verifikasi';
  // Batas 24 jam pengiriman laporan terlewati (sisa_detik_laporan negatif, dari GET /bookings)
  if (b.status === 'in_progress') return Number(b.sisa_detik_laporan) < 0 ? 'terlambat' : 'berlangsung';
  if (b.status === 'needs_reschedule') return 'jadwal_ulang';
  if (b.status === 'reschedule_pending') return 'konfirmasi_jadwal';
  if (b.status === 'confirmed') return 'terjadwal';
  if (!['paid', 'refund_pending'].includes(b.payment_status)) return 'bayar';
  if (!b.inspector_id) return 'tugaskan';
  return b.inspector_accepted ? 'terjadwal' : 'respons';
};
const LANGKAH: Record<Langkah, { label: string; ket: string; admin: boolean; cls: string }> = {
  bayar: { label: 'Menunggu pembayaran', admin: false, cls: 'text-amber-700 bg-amber-50 border-amber-200',
    ket: 'Customer belum membayar. Belum ada yang perlu dilakukan admin; booking batal otomatis bila tidak dibayar sampai batas waktu.' },
  tugaskan: { label: 'Tugaskan inspektor', admin: true, cls: 'text-blue-700 bg-blue-50 border-blue-200',
    ket: 'Pembayaran sudah lunas. Pilih inspektor yang bertugas di kota lokasi inspeksi. Bila belum ditugaskan dalam 24 jam (paling lambat 6 jam sebelum jadwal), sistem menugaskan inspektor yang tersedia secara otomatis.' },
  respons: { label: 'Menunggu respons inspektor', admin: false, cls: 'text-sky-700 bg-sky-50 border-sky-200',
    ket: 'Inspektor sudah ditugaskan tetapi belum menerima tugas. Bila tidak direspons dalam 24 jam (paling lambat 3 jam sebelum jadwal), tugas dialihkan otomatis ke inspektor lain.' },
  jadwal_ulang: { label: 'Perlu jadwal ulang', admin: true, cls: 'text-rose-700 bg-rose-50 border-rose-200',
    ket: 'Inspektor melaporkan kendala di lapangan. Usulkan jadwal baru kepada customer atau batalkan booking.' },
  konfirmasi_jadwal: { label: 'Menunggu customer setujui jadwal', admin: false, cls: 'text-amber-800 bg-amber-50 border-amber-300',
    ket: 'Usulan jadwal baru sudah dikirim. Jadwal berubah setelah customer menyetujuinya.' },
  terjadwal: { label: 'Terjadwal', admin: false, cls: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    ket: 'Inspektor sudah menerima tugas. Inspeksi dimulai oleh inspektor pada tanggal jadwal.' },
  berlangsung: { label: 'Inspeksi berlangsung', admin: false, cls: 'text-violet-700 bg-violet-50 border-violet-200',
    ket: 'Inspektor sedang mengisi hasil inspeksi. Laporan wajib dikirim dalam 24 jam sejak inspeksi dimulai.' },
  terlambat: { label: 'Laporan terlambat', admin: true, cls: 'text-red-700 bg-red-50 border-red-200',
    ket: 'Inspektor belum mengirim laporan melewati batas 24 jam sejak inspeksi dimulai. Hubungi inspektor; laporan tetap bisa dikirim dan akan ditandai terlambat.' },
  verifikasi: { label: 'Verifikasi hasil', admin: true, cls: 'text-orange-700 bg-orange-50 border-orange-200',
    ket: 'Inspektor sudah mengirim hasil inspeksi. Periksa lalu setujui atau kembalikan untuk revisi.' },
  selesai: { label: 'Selesai', admin: false, cls: 'text-green-700 bg-green-50 border-green-200',
    ket: 'Hasil inspeksi sudah diverifikasi dan dapat dilihat customer.' },
  batal: { label: 'Dibatalkan', admin: false, cls: 'text-slate-600 bg-slate-100 border-slate-200',
    ket: 'Booking sudah dibatalkan.' },
};

// Booking ditandai perlu jadwal ulang oleh sistem karena tidak ada inspektor yang menerima tugas
// (backend/utils/penugasanOtomatis.js), bukan karena laporan kendala dari inspektor.
const kendalaSistem = (b: any) => String(b?.issue_reason || '').startsWith('Belum ada inspektor');
const ketLangkah = (b: any) => langkahOf(b) === 'jadwal_ulang' && kendalaSistem(b)
  ? 'Belum ada inspektor yang menerima tugas hingga 3 jam sebelum jadwal. Usulkan jadwal baru kepada customer; bila customer membatalkan, dana dikembalikan penuh.'
  : LANGKAH[langkahOf(b)].ket;

// Tab penyaring di atas tabel.
const TAB: { kunci: string; label: string; cocok: (b: any) => boolean }[] = [
  { kunci: 'all', label: 'Semua', cocok: () => true },
  { kunci: 'perlu', label: 'Perlu Tindakan Admin', cocok: b => LANGKAH[langkahOf(b)].admin },
  { kunci: 'bayar', label: 'Menunggu Pembayaran', cocok: b => langkahOf(b) === 'bayar' },
  { kunci: 'tugaskan', label: 'Perlu Ditugaskan', cocok: b => langkahOf(b) === 'tugaskan' },
  { kunci: 'respons', label: 'Menunggu Inspektor', cocok: b => langkahOf(b) === 'respons' },
  { kunci: 'jadwal', label: 'Jadwal Ulang', cocok: b => ['jadwal_ulang', 'konfirmasi_jadwal'].includes(langkahOf(b)) },
  { kunci: 'terjadwal', label: 'Terjadwal', cocok: b => langkahOf(b) === 'terjadwal' },
  { kunci: 'berlangsung', label: 'Berlangsung', cocok: b => ['berlangsung', 'terlambat'].includes(langkahOf(b)) },
  { kunci: 'verifikasi', label: 'Perlu Verifikasi', cocok: b => langkahOf(b) === 'verifikasi' },
  { kunci: 'selesai', label: 'Selesai', cocok: b => langkahOf(b) === 'selesai' },
  { kunci: 'batal', label: 'Dibatalkan', cocok: b => langkahOf(b) === 'batal' },
];

const URUTAN: Record<string, string> = {
  prioritas: 'Prioritas tindakan', jadwal_asc: 'Jadwal terdekat', jadwal_desc: 'Jadwal terjauh',
  dibuat_desc: 'Dipesan terbaru', dibuat_asc: 'Dipesan terlama',
};
// Urutan bawaan: yang butuh tindakan admin muncul duluan.
const PRIORITAS: Record<Langkah, number> = {
  verifikasi: 0, terlambat: 1, jadwal_ulang: 2, tugaskan: 3, respons: 4, bayar: 5, konfirmasi_jadwal: 6,
  terjadwal: 7, berlangsung: 8, selesai: 9, batal: 10,
};

// Baris info "label: nilai" pada halaman detail.
const Baris = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100 last:border-0">
    <span className="text-sm text-slate-500 shrink-0">{label}</span>
    <span className="text-sm font-semibold text-slate-900 text-right min-w-0 break-words">{children}</span>
  </div>
);
const Kartu = ({ judul, ikon: Ikon, children }: { judul: string; ikon: any; children: ReactNode }) => (
  <div className="bg-white rounded-2xl border shadow-sm">
    <div className="px-5 py-4 border-b flex items-center gap-2">
      <Ikon size={18} className="text-blue-600" />
      <h3 className="font-bold text-slate-900">{judul}</h3>
    </div>
    <div className="px-5 py-2">{children}</div>
  </div>
);

export default function AdminBookings() {
  const { id: detailId } = useParams();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<any[]>([]);
  const [inspectors, setInspectors] = useState<any[]>([]);

  // Inspektor yang boleh ditugaskan pada sebuah booking: hanya yang kota
  // bertugasnya sama. city_id kosong = belum ditentukan, boleh ke kota mana pun.
  const inspektorUntuk = (booking: any) =>
    inspectors.filter((i: any) => !i.city_id || String(i.city_id) === String(booking?.city_id));

  // Inspektor yang pernah MENOLAK booking ini; tetap boleh dipilih, tetapi
  // diberi penanda agar admin tidak menugaskannya kembali tanpa disadari.
  const pernahMenolak = (booking: any, inspectorId: any) =>
    String(booking?.rejected_by || '')
      .split(',')
      .map((s: string) => s.trim())
      .includes(String(inspectorId));
  const [cities, setCities] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Penyaring & urutan (tab di atas tabel + pilihan kota/inspektor/urutan).
  const [tab, setTab] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [inspektorFilter, setInspektorFilter] = useState("all");
  const [urut, setUrut] = useState("prioritas");

  // Halaman detail booking (/admin/bookings/:id)
  const [detail, setDetail] = useState<any>(null);
  // Hapus booking (hanya saat mode sandbox menyala; backend juga memeriksa)
  const { sandbox } = useSandbox();
  const [hapusTarget, setHapusTarget] = useState<any>(null);
  const [menghapus, setMenghapus] = useState(false);
  const hapusBooking = async () => {
    if (!hapusTarget) return;
    setMenghapus(true);
    try {
      const res = await api.delete(`/admin/bookings/${hapusTarget.id}`);
      toast.success(res.data?.message || "Booking dihapus.");
      setHapusTarget(null);
      setDetail(null);
      navigate('/admin/bookings');
      fetchData();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal menghapus booking.");
    } finally {
      setMenghapus(false);
    }
  };
  const [detailLoading, setDetailLoading] = useState(false);

  // Modals
  const [selectedBooking, setSelectedBooking] = useState<any>(null);
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [ubahStatusManual, setUbahStatusManual] = useState(false);

  const [selectedInspector, setSelectedInspector] = useState("");
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const confirmCancelBooking = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await api.put(`/admin/bookings/${cancelTarget.id}`, { status: 'cancelled', cancel_reason: cancelReason.trim() || undefined });
      toast.success("Booking dibatalkan.");
      setCancelTarget(null);
      setCancelReason("");
      segarkan();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal membatalkan booking.");
    } finally {
      setCancelling(false);
    }
  };
  const [inspSchedule, setInspSchedule] = useState<any[]>([]);
  useEffect(() => {
    if (!selectedInspector) { setInspSchedule([]); return; }
    api.get(`/admin/inspectors/${selectedInspector}/schedule`)
      .then(r => setInspSchedule(r.data || []))
      .catch(() => setInspSchedule([]));
  }, [selectedInspector]);
  const [editData, setEditData] = useState({ scheduled_date: '', scheduled_time: '', inspector_id: '', status: '', payment_status: '', reschedule_reason: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Hasil inspeksi pada halaman detail (ringkasan + pratinjau foto/video).
  // Verifikasi dilakukan di halaman hasil lengkap /admin/bookings/:id/report.
  const [hasilDetail, setHasilDetail] = useState<any>(null);
  const [mediaIdx, setMediaIdx] = useState<number | null>(null);
  const mediaDetail = useMemo(
    () => kumpulkanMediaInspeksi(hasilDetail, detail?.vehicle_type === 'motor'),
    [hasilDetail, detail]
  );

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [bookingsRes, inspectorsRes, citiesRes] = await Promise.all([
        api.get('/bookings'),
        api.get('/admin/users?role=inspector'),
        api.get('/master/cities')
      ]);
      setBookings(bookingsRes.data);
      setInspectors(inspectorsRes.data);
      setCities(citiesRes.data);
    } catch (error) {
      toast.error("Gagal memuat data.");
    } finally {
      setIsLoading(false);
    }
  };

  const muatDetail = async () => {
    if (!detailId) { setDetail(null); return; }
    setDetailLoading(true);
    try {
      const res = await api.get(`/bookings/${detailId}`);
      setDetail(res.data);
      // Hasil inspeksi hanya ada setelah inspektor memulai inspeksi.
      if (['in_progress', 'pending_review', 'completed'].includes(res.data?.status)) {
        api.get(`/inspections/booking/${detailId}`)
          .then((r) => setHasilDetail(r.data))
          .catch(() => setHasilDetail(null));
      } else {
        setHasilDetail(null);
      }
    } catch (error: any) {
      setDetail(null);
      toast.error(error.response?.data?.message || "Gagal memuat detail booking.");
    } finally {
      setDetailLoading(false);
    }
  };

  // Muat ulang daftar dan (bila sedang dibuka) detail booking setelah ada perubahan.
  const segarkan = () => { fetchData(); if (detailId) muatDetail(); };

  useEffect(() => { fetchData(); }, []);
  useEffect(() => { muatDetail(); }, [detailId]);

  // Inspektor yang muncul di data booking (untuk pilihan filter).
  const inspektorDiData: [string, string][] = Array.from(
    new Map<string, string>(
      bookings.filter(b => b.inspector_id)
        .map((b): [string, string] => [String(b.inspector_id), String(b.inspector_name || `#${b.inspector_id}`)])
    ).entries()
  ).sort((a, b) => a[1].localeCompare(b[1], 'id', { sensitivity: 'base' }));

  const waktuJadwal = (b: any) =>
    `${String(b.scheduled_date || '').slice(0, 10)} ${String(b.scheduled_time || '').slice(0, 5)}`;

  const tabAktif = TAB.find(t => t.kunci === tab) || TAB[0];
  const lolosFilterLain = (b: any) => {
    if (cityFilter !== 'all' && String(b.city_id) !== cityFilter) return false;
    if (inspektorFilter === 'none' && b.inspector_id) return false;
    if (inspektorFilter !== 'all' && inspektorFilter !== 'none' && String(b.inspector_id) !== inspektorFilter) return false;
    return true;
  };

  const filteredBookings = bookings
    .filter(b => lolosFilterLain(b) && tabAktif.cocok(b))
    // Kolom gabungan untuk pencarian: nama & HP customer, no. booking, plat nomor, dan
    // kendaraan (merek, model, varian, paket, tahun, warna).
    .map(b => ({
      ...b,
      _cari: [b.booking_number, b.customer_name, b.customer_phone, b.contact_phone, b.plate_number,
        namaKendaraan(b), b.report_variant, b.category_name, b.report_year, b.report_color].filter(Boolean).join(' '),
    }))
    .sort((a, b) => {
      if (urut === 'jadwal_asc') return waktuJadwal(a).localeCompare(waktuJadwal(b));
      if (urut === 'jadwal_desc') return waktuJadwal(b).localeCompare(waktuJadwal(a));
      if (urut === 'dibuat_asc') return String(a.created_at).localeCompare(String(b.created_at));
      if (urut === 'dibuat_desc') return String(b.created_at).localeCompare(String(a.created_at));
      const pa = PRIORITAS[langkahOf(a)], pb = PRIORITAS[langkahOf(b)];
      if (pa !== pb) return pa - pb;
      // dalam prioritas sama: jadwal terdekat dulu
      return waktuJadwal(a).localeCompare(waktuJadwal(b));
    });

  const adaFilter = tab !== 'all' || cityFilter !== 'all' || inspektorFilter !== 'all' || urut !== 'prioritas';
  const resetFilter = () => { setTab('all'); setCityFilter('all'); setInspektorFilter('all'); setUrut('prioritas'); };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const { payment_status, ...isian } = editData; // payment_status otomatis, tidak dikirim
      // Status hanya dikirim bila admin sengaja mengubahnya secara manual.
      const payload: any = { ...isian };
      if (!ubahStatusManual) delete payload.status;
      const res = await api.put(`/admin/bookings/${selectedBooking.id}`, payload);
      // Perubahan jadwal tidak langsung berlaku: customer harus menyetujui dulu.
      toast.success(res.data?.status === 'reschedule_pending'
        ? "Usulan jadwal ulang dikirim. Menunggu konfirmasi customer."
        : "Booking berhasil diperbarui.");
      setIsEditDialogOpen(false);
      setIsAssignDialogOpen(false);
      segarkan();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal memperbarui booking.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (b: any) => {
    setSelectedBooking(b);
    setUbahStatusManual(false);
    setEditData({
        scheduled_date: b.scheduled_date ? String(b.scheduled_date).split('T')[0] : '',
        scheduled_time: b.scheduled_time ? String(b.scheduled_time).substring(0, 5) : '',
        inspector_id: b.inspector_id?.toString() || '',
        status: b.status,
        payment_status: b.payment_status || 'unpaid',
        reschedule_reason: ''
    });
    setIsEditDialogOpen(true);
  };

  const openAssignModal = (b: any) => {
    setSelectedBooking(b);
    setSelectedInspector(b.inspector_id ? String(b.inspector_id) : "");
    setIsAssignDialogOpen(true);
  };

  // (#14) Admin mengunduh PDF hasil inspeksi (boleh untuk pending_review & completed).
  const downloadReport = async (inspectionId: number) => {
    try {
      const response = await api.get(`/inspections/${inspectionId}/pdf`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
      window.open(url, "_blank");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mengunduh laporan.");
    }
  };

  const viewReportByBooking = async (bookingId: number) => {
    try {
      const res = await api.get(`/inspections/booking/${bookingId}`);
      if (res.data?.id) downloadReport(res.data.id);
      else toast.error("Hasil inspeksi belum tersedia.");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Hasil inspeksi belum tersedia.");
    }
  };

  // Tombol tindakan utama sesuai langkah booking (dipakai di tabel dan halaman detail).
  const TombolLangkah = ({ b, besar = false }: { b: any; besar?: boolean }) => {
    const l = langkahOf(b);
    const ukuran = besar ? "h-10 px-4" : "h-8";
    const henti = (fn: () => void) => (e: ReactMouseEvent) => { e.stopPropagation(); fn(); };
    if (l === 'tugaskan') return (
      <Button size="sm" className={cn(ukuran, "bg-blue-600 hover:bg-blue-700 gap-2")} onClick={henti(() => openAssignModal(b))}>
        <UserPlus size={14} /> {besar ? 'Tugaskan Inspektor' : 'Tugaskan'}
      </Button>
    );
    if (l === 'respons') return (
      <Button size="sm" variant="outline" className={cn(ukuran, "gap-2 border-sky-200 text-sky-700 hover:bg-sky-50")} onClick={henti(() => openAssignModal(b))}>
        <UserPlus size={14} /> {besar ? 'Ganti Inspektor' : 'Ganti'}
      </Button>
    );
    if (l === 'verifikasi') return (
      <Button size="sm" className={cn(ukuran, "bg-amber-500 hover:bg-amber-600 gap-2")} onClick={henti(() => navigate(`/admin/bookings/${b.id}/report`))}>
        <ShieldCheck size={14} /> {besar ? 'Verifikasi Hasil' : 'Verifikasi'}
      </Button>
    );
    if (l === 'jadwal_ulang') return (
      <Button size="sm" className={cn(ukuran, "bg-rose-600 hover:bg-rose-700 gap-2")} onClick={henti(() => openEditModal(b))}>
        <CalendarClock size={14} /> {besar ? 'Usulkan Jadwal Baru' : 'Jadwalkan Ulang'}
      </Button>
    );
    return null;
  };

  const columns = [
    {
      header: "Booking",
      accessorKey: "booking_number",
      cell: (b: any) => (
        <div className="flex flex-col">
          <span className="font-bold text-blue-600 whitespace-nowrap">{b.booking_number}</span>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Dipesan {formatTanggalJam(b.created_at, { short: true })}</span>
        </div>
      )
    },
    {
      header: "Customer",
      accessorKey: "customer_name",
      cell: (b: any) => (
        <div className="flex flex-col">
          <span className="font-bold text-slate-900">{b.customer_name}</span>
          <span className="text-xs text-slate-500">{b.contact_phone || b.customer_phone || '-'}</span>
        </div>
      )
    },
    {
      header: "Kendaraan",
      accessorKey: "model_name",
      cell: (b: any) => (
        <div className="flex flex-col">
          <span className="font-medium text-slate-800">{namaKendaraan(b)}</span>
          <span className="text-xs text-slate-500">
            {[b.category_name !== namaKendaraan(b) && b.category_name, b.plate_number && b.plate_number.toUpperCase()]
              .filter(Boolean).join(' · ') || '-'}
          </span>
        </div>
      )
    },
    {
      header: "Jadwal & Lokasi",
      accessorKey: "scheduled_date",
      cell: (b: any) => (
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-slate-800 whitespace-nowrap">{formatTanggal(b.scheduled_date, { weekday: true, short: true })}</span>
          <span className="text-xs text-slate-500 whitespace-nowrap">{formatJam(b.scheduled_time)} · {b.city_name}</span>
          {b.status === 'reschedule_pending' && b.pending_date && (
            <span className="text-[11px] font-semibold text-amber-700 whitespace-nowrap">
              Usulan: {formatTanggal(b.pending_date, { short: true })}, {formatJam(b.pending_time)}
            </span>
          )}
        </div>
      )
    },
    {
      header: "Pembayaran",
      accessorKey: "payment_status",
      cell: (b: any) => (
        <div className="flex flex-col items-start gap-1">
          <PaymentBadge status={b.payment_status} />
          <span className="text-[11px] font-bold text-slate-500">{rupiah(b.inspection_price)}</span>
          {langkahOf(b) === 'bayar' && b.payment_deadline && (
            <span className="text-[11px] text-rose-600 whitespace-nowrap">Batas {formatTanggalJam(b.payment_deadline, { short: true })}</span>
          )}
        </div>
      )
    },
    {
      header: "Inspektor",
      accessorKey: "inspector_name",
      cell: (b: any) => {
        if (!b.inspector_name) return (
          <div className="flex flex-col">
            <span className="text-xs italic text-slate-400">Belum ditugaskan</span>
            <KeteranganBatasPenugasan b={b} />
          </div>
        );
        const ins = inspectors.find((i: any) => String(i.id) === String(b.inspector_id));
        const bedaKota = ins?.city_id && String(ins.city_id) !== String(b.city_id);
        return (
          <div className="flex flex-col">
            <span className="text-sm font-medium text-slate-800">{b.inspector_name}</span>
            <span className={cn("text-[11px] font-semibold",
              b.inspector_accepted ? "text-green-600" : "text-sky-600")}>
              {b.inspector_accepted ? 'Sudah menerima tugas' : 'Belum merespons'}
            </span>
            {bedaKota && <span className="text-[11px] font-semibold text-amber-600">Kota tugas: {ins.city_name}</span>}
            <KeteranganBatasPenugasan b={b} />
            <KeteranganBatasInspeksi b={b} />
          </div>
        );
      }
    },
    {
      header: "Langkah Berikutnya",
      accessorKey: "id",
      cell: (b: any) => {
        const l = LANGKAH[langkahOf(b)];
        return (
          <div className="flex flex-col items-start gap-1.5">
            <span className={cn("text-[11px] font-bold px-2 py-0.5 rounded-md border whitespace-nowrap", l.cls)}>{l.label}</span>
            <TombolLangkah b={b} />
          </div>
        );
      }
    }
  ];

  // ───────────────────────── Halaman detail booking ─────────────────────────
  const halamanDetail = () => {
    if (detailLoading && !detail) {
      return (
        <div className="py-24 flex flex-col items-center text-slate-500">
          <Loader2 className="animate-spin mb-3" size={28} /> Memuat detail booking...
        </div>
      );
    }
    if (!detail) {
      return (
        <div className="py-24 text-center">
          <p className="font-bold text-slate-800 mb-4">Booking tidak ditemukan.</p>
          <Button variant="outline" onClick={() => navigate('/admin/bookings')}>Kembali ke daftar</Button>
        </div>
      );
    }
    const b = detail;
    const l = LANGKAH[langkahOf(b)];
    const hp = b.contact_phone || b.customer_phone;
    const wa = linkWhatsApp(hp);
    const ins = inspectors.find((i: any) => String(i.id) === String(b.inspector_id));
    const penolak = String(b.rejected_by || '').split(',').map((s: string) => s.trim()).filter(Boolean)
      .map((idIns: string) => inspectors.find((i: any) => String(i.id) === idIns)?.name || `#${idIns}`);
    const belumLunas = !['paid', 'refund_pending'].includes(b.payment_status) && b.status !== 'cancelled';
    const bisaUbahJadwal = !['completed', 'cancelled', 'in_progress', 'pending_review'].includes(b.status);
    const adaHasil = ['pending_review', 'completed'].includes(b.status);
    const peta = b.latitude && b.longitude ? `https://www.google.com/maps?q=${b.latitude},${b.longitude}` : null;
    const META_REFUND: Record<string, string> = {
      pending: 'Menunggu diproses', processing: 'Sedang diproses', completed: 'Sudah ditransfer',
      rejected: 'Ditolak', not_eligible: 'Tidak berhak refund',
    };

    return (
      <div className="max-w-6xl">
        <Link to="/admin/bookings" className="inline-flex items-center text-slate-500 hover:text-blue-600 font-bold text-xs uppercase tracking-widest mb-5 group">
          <ArrowLeft size={16} className="mr-2 group-hover:-translate-x-1 transition-transform" /> Kembali ke daftar booking
        </Link>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-xs font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-full uppercase tracking-widest">{b.booking_number}</span>
              <StatusBadge status={b.status} paymentStatus={b.payment_status ?? null} />
              <PaymentBadge status={b.payment_status} />
              <KeteranganBatasInspeksi b={b} className="text-xs" />
            </div>
            <h1 className="text-3xl font-black text-slate-900">{namaKendaraan(b)}</h1>
            <p className="text-sm text-slate-500 mt-1">Dipesan pada {formatTanggalJam(b.created_at, { weekday: true })}</p>
          </div>
        </div>

        {/* Langkah berikutnya + tindakan */}
        <div className={cn("rounded-2xl border p-5 mb-6", l.cls)}>
          <p className="text-[11px] font-black uppercase tracking-widest opacity-80 mb-1">
            {l.admin ? 'Perlu tindakan admin' : 'Posisi booking saat ini'}
          </p>
          <p className="text-lg font-black">{l.label}</p>
          <p className="text-sm mt-1 opacity-90">{ketLangkah(b)}</p>
          <KeteranganBatasPenugasan b={b} className="block mt-2 text-sm" />
          <div className="flex flex-wrap gap-2 mt-4">
            <TombolLangkah b={b} besar />
            {adaHasil && b.status === 'completed' && (
              <Button variant="outline" className="h-10 gap-2 bg-white" onClick={() => navigate(`/admin/bookings/${b.id}/report`)}>
                <FileText size={16} /> Lihat Hasil Inspeksi
              </Button>
            )}
            {adaHasil && (
              <Button variant="outline" className="h-10 gap-2 bg-white" onClick={() => viewReportByBooking(b.id)}>
                <Download size={16} /> Unduh PDF
              </Button>
            )}
            {bisaUbahJadwal && langkahOf(b) !== 'jadwal_ulang' && (
              <Button variant="outline" className="h-10 gap-2 bg-white" onClick={() => openEditModal(b)}>
                <CalendarClock size={16} /> Ubah Jadwal / Inspektor
              </Button>
            )}
            {!['completed', 'cancelled'].includes(b.status) && (
              <Button variant="outline" className="h-10 gap-2 bg-white border-rose-200 text-rose-600 hover:bg-rose-50"
                onClick={() => { setCancelReason(""); setCancelTarget(b); }}>
                <XCircle size={16} /> Batalkan Booking
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <Kartu judul="Customer" ikon={User}>
              <Baris label="Nama">{b.customer_name}</Baris>
              <Baris label="No. HP / WhatsApp">
                {hp ? (
                  <span className="inline-flex items-center gap-2">
                    {hp}
                    {wa && <a href={wa} target="_blank" rel="noreferrer" className="text-green-600 hover:underline inline-flex items-center gap-1 text-xs font-bold">
                      <Phone size={12} /> WhatsApp</a>}
                  </span>
                ) : '-'}
              </Baris>
              {b.customer_email && (
                <Baris label="Email">
                  <a href={`mailto:${b.customer_email}`} className="text-blue-600 hover:underline inline-flex items-center gap-1"><Mail size={12} />{b.customer_email}</a>
                </Baris>
              )}
            </Kartu>

            <Kartu judul="Kendaraan" ikon={Car}>
              <Baris label="Jenis">{b.vehicle_type === 'motor' ? 'Motor' : 'Mobil'}</Baris>
              <Baris label="Paket inspeksi">{b.category_name || '-'}</Baris>
              <Baris label="Merek / model">
                {[b.brand_name, b.model_name, b.variant_name].filter(Boolean).join(' ') || 'Diisi inspektor saat pemeriksaan'}
              </Baris>
              {(b.report_year || b.report_color) && <Baris label="Tahun / warna">{[b.report_year, b.report_color].filter(Boolean).join(' · ')}</Baris>}
              <Baris label="Plat nomor"><span className="uppercase">{b.plate_number || '-'}</span></Baris>
            </Kartu>

            <Kartu judul="Jadwal & Lokasi" ikon={MapPin}>
              <Baris label="Tanggal">{formatTanggal(b.scheduled_date, { weekday: true })}</Baris>
              <Baris label="Jam">{formatJam(b.scheduled_time)}</Baris>
              <Baris label="Kota">{b.city_name}</Baris>
              <Baris label="Alamat">
                <span className="font-medium">{b.address || '-'}</span>
                {peta && (
                  <a href={peta} target="_blank" rel="noreferrer" className="mt-1 text-blue-600 hover:underline inline-flex items-center gap-1 text-xs font-bold">
                    <ExternalLink size={12} /> Buka titik di peta
                  </a>
                )}
              </Baris>
              {b.notes && <Baris label="Permintaan khusus"><span className="font-medium italic">"{b.notes}"</span></Baris>}
              {b.status === 'reschedule_pending' && b.pending_date && (
                <Baris label="Usulan jadwal baru">
                  <span className="text-amber-700">{formatTanggal(b.pending_date, { weekday: true })}, {formatJam(b.pending_time)}</span>
                  {b.reschedule_reason && <span className="block text-xs font-medium text-slate-500">Alasan: {b.reschedule_reason}</span>}
                </Baris>
              )}
              {b.issue_reason && (!kendalaSistem(b) || ['needs_reschedule', 'reschedule_pending'].includes(b.status)) && (
                <div className="my-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 flex gap-2">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <span><b>{kendalaSistem(b) ? 'Kendala:' : 'Kendala dari inspektor:'}</b> {b.issue_reason}</span>
                </div>
              )}
            </Kartu>
          </div>

          <div className="space-y-6">
            {hasilDetail && String(hasilDetail.booking_id) === String(b.id) && (() => {
              const h = hasilDetail;
              const STATUS_HASIL: Record<string, [string, string]> = {
                in_progress: ['Masih dikerjakan inspektor', 'text-violet-600'],
                pending_review: ['Menunggu verifikasi admin', 'text-orange-600'],
                completed: ['Sudah diverifikasi — terlihat oleh customer', 'text-green-600'],
              };
              const [ketStatus, warna] = STATUS_HASIL[h.status] || [h.status, 'text-slate-600'];
              const jmlFoto = mediaDetail.filter((m) => m.type === 'image').length;
              const jmlVideo = mediaDetail.filter((m) => m.type === 'video').length;
              const tampil = mediaDetail.slice(0, 7);
              const sisa = mediaDetail.length - tampil.length;
              return (
                <Kartu judul="Hasil Inspeksi" ikon={FileText}>
                  <Baris label="No. inspeksi"><span className="font-mono text-xs">{h.inspection_number}</span></Baris>
                  <Baris label="Status"><span className={warna}>{ketStatus}</span></Baris>
                  {h.overall_score && (
                    <Baris label="Skor keseluruhan">
                      {h.overall_score}
                      <span className="text-slate-400 font-medium"> · Eks {h.exterior_score || '-'} · Int {h.interior_score || '-'} · Mesin {h.engine_score || '-'} · Kaki {h.kakikaki_score || '-'}</span>
                    </Baris>
                  )}
                  {Number(h.estimated_price) > 0 && <Baris label="Estimasi harga">{rupiah(h.estimated_price)}</Baris>}
                  <div className="py-3">
                    <p className="text-sm text-slate-500 mb-2 flex items-center gap-1.5">
                      <Images size={14} /> {jmlFoto} foto{jmlVideo > 0 ? ` · ${jmlVideo} video` : ''}
                      {mediaDetail.length > 0 && <span className="text-slate-400">— klik untuk memperbesar</span>}
                    </p>
                    {mediaDetail.length > 0 ? (
                      <div className="grid grid-cols-4 gap-2">
                        {tampil.map((m, i) => (
                          <div key={i}><MediaThumb m={m} onClick={() => setMediaIdx(i)} className="w-full aspect-square" /></div>
                        ))}
                        {sisa > 0 && (
                          <button type="button" onClick={() => setMediaIdx(tampil.length)}
                            className="w-full aspect-square rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 font-black text-sm">
                            +{sisa}
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm italic text-slate-400">Belum ada foto atau video.</p>
                    )}
                    <Button className={cn("w-full mt-3 rounded-xl gap-2", h.status === 'pending_review' ? "bg-amber-500 hover:bg-amber-600" : "bg-blue-600 hover:bg-blue-700")}
                      onClick={() => navigate(`/admin/bookings/${b.id}/report`)}>
                      {h.status === 'pending_review' ? <><ShieldCheck size={16} /> Periksa &amp; Verifikasi Hasil Lengkap</> : <><FileText size={16} /> Buka Hasil Lengkap</>}
                    </Button>
                  </div>
                </Kartu>
              );
            })()}

            <Kartu judul="Pembayaran" ikon={CreditCard}>
              <Baris label="Biaya inspeksi">{rupiah(b.inspection_price)}</Baris>
              <Baris label="Status"><PaymentBadge status={b.payment_status} /></Baris>
              {labelMetodeBayar(b.payment_type) && <Baris label="Metode">{labelMetodeBayar(b.payment_type)}</Baris>}
              {b.midtrans_order_id && <Baris label="No. order Midtrans"><span className="font-mono text-xs">{b.midtrans_order_id}</span></Baris>}
              {belumLunas && b.payment_deadline && (
                <Baris label="Batas pembayaran"><span className="text-rose-600">{formatTanggalJam(b.payment_deadline, { short: true })}</span></Baris>
              )}
              {b.refund && (
                <div className="my-2 rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm text-violet-800 space-y-1">
                  <p className="font-bold">Pengembalian dana: {META_REFUND[b.refund.status] || b.refund.status} · {rupiah(b.refund.refund_amount)}</p>
                  {b.refund.policy_note && <p className="text-xs">{b.refund.policy_note}</p>}
                  {b.refund.bank_account_number
                    ? <p className="text-xs">Rekening: {b.refund.bank_name} {b.refund.bank_account_number} a.n. {b.refund.bank_account_name}</p>
                    : <p className="text-xs">Rekening tujuan belum diisi customer.</p>}
                  <Link to="/admin/refunds" className="text-xs font-bold underline">Buka halaman Pengembalian Dana</Link>
                </div>
              )}
            </Kartu>

            <Kartu judul="Inspektor" ikon={ShieldCheck}>
              {b.inspector_name ? (
                <>
                  <Baris label="Nama">{b.inspector_name}</Baris>
                  {ins?.phone && (
                    <Baris label="No. HP">
                      <span className="inline-flex items-center gap-2">{ins.phone}
                        {linkWhatsApp(ins.phone) && <a href={linkWhatsApp(ins.phone)!} target="_blank" rel="noreferrer" className="text-green-600 hover:underline text-xs font-bold">WhatsApp</a>}
                      </span>
                    </Baris>
                  )}
                  <Baris label="Kota tugas">
                    {ins?.city_name || '-'}
                    {ins?.city_id && String(ins.city_id) !== String(b.city_id) && <span className="block text-xs text-amber-600">Berbeda dengan kota inspeksi</span>}
                  </Baris>
                  <Baris label="Status tugas">
                    <span className={b.inspector_accepted ? 'text-green-600' : 'text-sky-600'}>
                      {b.inspector_accepted ? 'Sudah menerima tugas' : 'Belum merespons'}
                    </span>
                  </Baris>
                  {b.inspector_avg_rating && (
                    <Baris label="Rating">
                      <span className="inline-flex items-center gap-1"><Star size={13} className="text-amber-400 fill-amber-400" />
                        {b.inspector_avg_rating} <span className="text-slate-400 font-medium">({b.inspector_review_count} ulasan)</span></span>
                    </Baris>
                  )}
                </>
              ) : (
                <p className="text-sm italic text-slate-400 py-3">Belum ada inspektor yang ditugaskan.</p>
              )}
              {penolak.length > 0 && (
                <div className="my-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex gap-2">
                  <Info size={14} className="shrink-0 mt-0.5" />
                  <span>Pernah ditolak oleh: <b>{penolak.join(', ')}</b></span>
                </div>
              )}
            </Kartu>

            {b.my_review && (
              <Kartu judul="Ulasan Customer" ikon={Star}>
                <div className="py-3">
                  <p className="text-amber-400 text-lg leading-none mb-2">
                    {'★'.repeat(Number(b.my_review.rating) || 0)}<span className="text-slate-200">{'★'.repeat(5 - (Number(b.my_review.rating) || 0))}</span>
                  </p>
                  <p className="text-sm text-slate-600 italic">{b.my_review.comment ? `"${b.my_review.comment}"` : 'Tanpa komentar.'}</p>
                </div>
              </Kartu>
            )}
          </div>
        </div>

        {/* Mode sandbox: hapus booking uji coba beserta seluruh datanya */}
        {sandbox && (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/60 p-5 flex flex-col sm:flex-row sm:items-center gap-4">
            <FlaskConical size={20} className="text-amber-600 shrink-0" />
            <div className="flex-1">
              <p className="font-bold text-slate-800">Hapus booking ini (mode sandbox)</p>
              <p className="text-sm text-slate-600">Booking, hasil inspeksi, foto, pembayaran, refund, ulasan, saldo inspektor, dan notifikasinya dihapus permanen. Tombol ini hanya muncul saat mode sandbox menyala.</p>
            </div>
            <Button variant="outline" className="h-10 gap-2 border-red-200 bg-white text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setHapusTarget(b)}>
              <Trash2 size={16} /> Hapus Booking
            </Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <AdminLayout>
      {detailId ? halamanDetail() : (
        <>
          <PageHeader
            title="Manajemen Booking"
            subtitle="Klik sebuah booking untuk melihat detail lengkap. Kolom Langkah Berikutnya menunjukkan apa yang perlu dilakukan."
            actions={adaFilter ? (
              <Button variant="outline" className="bg-white gap-2" onClick={resetFilter}>
                <XCircle size={16} /> Hapus Filter
              </Button>
            ) : null}
          />

          {/* Tab penyaring dengan jumlah booking */}
          <div className="flex gap-2 overflow-x-auto pb-2 mb-3 -mx-1 px-1">
            {TAB.map(t => {
              const jumlah = bookings.filter(b => lolosFilterLain(b) && t.cocok(b)).length;
              const aktif = tab === t.kunci;
              const sorot = t.kunci === 'perlu' && jumlah > 0 && !aktif;
              return (
                <button key={t.kunci} type="button" onClick={() => setTab(t.kunci)}
                  className={cn("shrink-0 px-3.5 py-2 rounded-full text-sm font-bold border transition-colors",
                    aktif ? "bg-blue-600 text-white border-blue-600"
                      : sorot ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50")}>
                  {t.label}
                  <span className={cn("ml-2 text-xs", aktif ? "text-blue-100" : "text-slate-400")}>{jumlah}</span>
                </button>
              );
            })}
          </div>

          {/* Penyaring tambahan */}
          <div className="flex flex-wrap gap-3 mb-4">
            <Select value={cityFilter} onValueChange={(v: any) => setCityFilter(String(v))}>
              <SelectTrigger className="w-48 bg-white">
                <SelectValue>{cityFilter === 'all' ? 'Semua kota' : (cities.find((c: any) => String(c.id) === cityFilter)?.name || 'Kota')}</SelectValue>
              </SelectTrigger>
              <SelectContent align="start" alignItemWithTrigger={false}>
                <SelectItem value="all">Semua kota</SelectItem>
                {cities.map((c: any) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={inspektorFilter} onValueChange={(v: any) => setInspektorFilter(String(v))}>
              <SelectTrigger className="w-56 bg-white">
                <SelectValue>
                  {inspektorFilter === 'all' ? 'Semua inspektor' : inspektorFilter === 'none' ? 'Belum ditugaskan'
                    : (inspektorDiData.find(([k]) => k === inspektorFilter)?.[1] || 'Inspektor')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start" alignItemWithTrigger={false}>
                <SelectItem value="all">Semua inspektor</SelectItem>
                <SelectItem value="none">Belum ditugaskan</SelectItem>
                {inspektorDiData.map(([k, nama]) => <SelectItem key={k} value={k}>{nama}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={urut} onValueChange={(v: any) => setUrut(String(v))}>
              <SelectTrigger className="w-64 bg-white">
                <SelectValue>Urutkan: {URUTAN[urut]}</SelectValue>
              </SelectTrigger>
              <SelectContent align="start" alignItemWithTrigger={false}>
                {Object.entries(URUTAN).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <DataTable
            columns={columns}
            data={filteredBookings}
            isLoading={isLoading}
            searchPlaceholder="Cari nama, no. HP, no. booking, plat, atau kendaraan..."
            searchKey="_cari"
            resetKey={[tab, cityFilter, inspektorFilter, urut].join("|")}
            onRowClick={(b: any) => navigate(`/admin/bookings/${b.id}`)}
          />
        </>
      )}


      {/* Assign Inspector Dialog */}
      <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
        <DialogContent className="max-w-md">
            <DialogHeader>
                <DialogTitle className="text-xl font-bold">Tugaskan Inspektor</DialogTitle>
                <p className="text-sm text-slate-500">Pilih inspektor yang tersedia untuk mengerjakan Booking #{selectedBooking?.booking_number}</p>
            </DialogHeader>
            
            <div className="py-4 space-y-4">
                <div className="p-4 bg-slate-50 rounded-xl border space-y-2">
                    <div className="flex justify-between">
                        <span className="text-sm font-medium text-slate-500">Customer</span>
                        <span className="text-sm font-bold">{selectedBooking?.customer_name}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-sm font-medium text-slate-500">Kendaraan</span>
                        <span className="text-sm font-bold">{selectedBooking ? namaKendaraan(selectedBooking) : '-'}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-sm font-medium text-slate-500">Jadwal</span>
                        <span className="text-sm font-bold">
                            {selectedBooking ? `${formatTanggal(selectedBooking.scheduled_date, { short: true })}, ${formatJam(selectedBooking.scheduled_time)}` : '-'}
                        </span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-sm font-medium text-slate-500">Kota</span>
                        <span className="text-sm font-bold">{selectedBooking?.city_name || '-'}</span>
                    </div>
                </div>

                <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">Pilih Inspektor</label>
                    <Select value={selectedInspector} onValueChange={setSelectedInspector}>
                        <SelectTrigger className="w-full py-6">
                            <SelectValue placeholder="Pilih inspektor tersedia">
                                {(() => {
                                    const ins = inspectors.find(i => i.id.toString() === selectedInspector);
                                    return ins ? (
                                        <span className="truncate">
                                            <span className="font-semibold text-slate-800">{ins.name}</span>
                                            <span className="text-xs text-slate-400"> · {ins.email}</span>
                                        </span>
                                    ) : null;
                                })()}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent align="start" alignItemWithTrigger={false} className="max-h-72">
                            {inspektorUntuk(selectedBooking).length === 0 ? (
                                <div className="px-3 py-4 text-sm text-slate-500">
                                    Belum ada inspektor yang bertugas di kota ini.
                                </div>
                            ) : inspektorUntuk(selectedBooking).map((ins: any) => (
                                <SelectItem key={ins.id} value={ins.id.toString()} className="py-2">
                                    {/* Nama + email (membedakan inspektor bernama sama) dan kota */}
                                    <div className="flex items-center gap-3 w-full min-w-0">
                                        <Avatar className="h-8 w-8 shrink-0">
                                            <AvatarImage src={ins.avatar} />
                                            <AvatarFallback>{ins.name.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold text-slate-800 truncate">{ins.name}</p>
                                            <p className="text-[11px] text-slate-400 truncate">
                                                {ins.email}{ins.city_name ? ` · ${ins.city_name}` : ''}
                                            </p>
                                        </div>
                                        {pernahMenolak(selectedBooking, ins.id) && (
                                            <span className="shrink-0 text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                                pernah menolak
                                            </span>
                                        )}
                                    </div>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {selectedInspector && (
                        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <p className="text-[11px] font-black text-slate-500 uppercase tracking-widest mb-2">Jadwal inspektor ini</p>
                            {inspSchedule.length === 0 ? (
                                <p className="text-xs text-slate-400">Belum ada jadwal aktif. Aman ditugaskan.</p>
                            ) : (
                                <ul className="space-y-1 max-h-32 overflow-auto">
                                    {inspSchedule.map((s: any) => {
                                        const sameDate = selectedBooking && String(s.scheduled_date).slice(0,10) === String(selectedBooking.scheduled_date).slice(0,10);
                                        const sameTime = selectedBooking && String(s.scheduled_time || '').slice(0,5) === String(selectedBooking.scheduled_time || '').slice(0,5);
                                        const clash = !!(sameDate && sameTime);
                                        return (
                                            <li key={s.id} className={`text-xs flex items-center justify-between gap-2 px-2 py-1 rounded ${clash ? 'bg-red-100 text-red-700 font-bold' : 'text-slate-600'}`}>
                                                <span>{formatTanggal(s.scheduled_date)}{s.scheduled_time ? ` • ${String(s.scheduled_time).substring(0,5)} WIB` : ''}</span>
                                                <span className="truncate">{s.label}{clash ? ' — BENTROK!' : ''}</span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <DialogFooter>
                <Button variant="outline" onClick={() => setIsAssignDialogOpen(false)}>Batal</Button>
                <Button 
                    className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800" 
                    onClick={() => {
                        setEditData({...editData, inspector_id: selectedInspector});
                        // Since this is a simple assign, we can just call handleUpdate with the new inspector
                        api.put(`/admin/bookings/${selectedBooking.id}`, { inspector_id: selectedInspector })
                           .then(() => { toast.success("Inspektor ditugaskan. Menunggu inspektor menerima tugas."); setIsAssignDialogOpen(false); segarkan(); })
                           .catch(e => toast.error(e.response?.data?.message || "Gagal menugaskan inspektor."));
                    }}
                    disabled={!selectedInspector}
                >
                    Konfirmasi Penugasan
                </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Booking Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-md">
            <DialogHeader>
                <DialogTitle className="text-xl font-bold">Ubah Jadwal / Inspektor</DialogTitle>
                <p className="text-sm text-slate-500">Booking {selectedBooking?.booking_number}. Jadwal baru dikirim sebagai usulan ke customer.</p>
            </DialogHeader>
            
            <form onSubmit={handleUpdate} className="py-4 space-y-4">
                {selectedBooking?.status === 'needs_reschedule' && selectedBooking?.issue_reason && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                        <b>{kendalaSistem(selectedBooking) ? 'Kendala:' : 'Kendala dari inspektor:'}</b> {selectedBooking.issue_reason}
                        <div className="text-xs text-rose-500 mt-1">Ubah tanggal/jam di bawah untuk mengirim usulan jadwal baru ke customer, atau batalkan booking.</div>
                    </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label>Tanggal Inspeksi</Label>
                        <InputTanggal value={editData.scheduled_date} required
                            onChange={(v) => setEditData({...editData, scheduled_date: v})} />
                    </div>
                    <div className="space-y-2">
                        <Label>Waktu</Label>
                        <div className="relative">
                            <Clock size={16} className="absolute left-3 top-3 text-slate-400" />
                            <Input 
                                type="time" 
                                className="pl-10" 
                                value={editData.scheduled_time} 
                                onChange={e => setEditData({...editData, scheduled_time: e.target.value})}
                                required 
                            />
                        </div>
                    </div>
                </div>

                {/* Perubahan jadwal WAJIB dikonfirmasi customer sebelum berlaku. */}
                {selectedBooking && (
                    editData.scheduled_date !== String(selectedBooking.scheduled_date || '').split('T')[0] ||
                    editData.scheduled_time !== String(selectedBooking.scheduled_time || '').substring(0, 5)
                ) && (
                    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4">
                        <p className="text-xs font-bold text-amber-800 leading-relaxed">
                            Jadwal ini akan dikirim sebagai <b>usulan</b> ke customer. Jadwal resmi
                            baru berubah setelah customer menyetujuinya lewat halaman booking.
                        </p>
                        <Label className="text-amber-900">Alasan Jadwal Ulang (opsional)</Label>
                        <Input
                            value={editData.reschedule_reason}
                            onChange={e => setEditData({ ...editData, reschedule_reason: e.target.value })}
                            placeholder="Contoh: inspektor berhalangan karena cuaca ekstrem."
                            maxLength={255}
                            className="bg-white"
                        />
                    </div>
                )}

                <div className="space-y-2">
                    <Label>Inspektor Bertugas</Label>
                    <Select value={editData.inspector_id} onValueChange={v => setEditData({...editData, inspector_id: v})}>
                        <SelectTrigger>
                            <SelectValue placeholder="Pilih Inspektor">
                                {inspectors.find(i => i.id.toString() === editData.inspector_id)?.name || 'Pilih Inspektor'}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent align="start" alignItemWithTrigger={false}>
                            <SelectItem value="">Belum Ditugaskan</SelectItem>
                            {inspektorUntuk(selectedBooking).map((ins: any) => (
                                <SelectItem key={ins.id} value={ins.id.toString()}>
                                    {ins.name}{ins.city_name ? ` · ${ins.city_name}` : ''}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* Status bergerak otomatis; ubah manual hanya untuk koreksi data. */}
                {!ubahStatusManual ? (
                    <button type="button" onClick={() => setUbahStatusManual(true)}
                        className="text-xs font-bold text-slate-500 hover:text-blue-600 underline underline-offset-2">
                        Ubah status pesanan secara manual (lanjutan)
                    </button>
                ) : (
                    <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                    <Label>Status Pesanan</Label>
                    <Select value={editData.status} onValueChange={v => setEditData({...editData, status: v})}>
                        <SelectTrigger>
                            <SelectValue placeholder="Pilih Status">
                                {({
                                    pending: 'Pending', confirmed: 'Terkonfirmasi', in_progress: 'Sedang Jalan',
                                    pending_review: 'Menunggu Verifikasi', completed: 'Selesai',
                                    cancelled: 'Dibatalkan', needs_reschedule: 'Perlu Jadwal Ulang',
                                } as Record<string, string>)[editData.status] || 'Pilih Status'}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="pending">Pending</SelectItem>
                            <SelectItem value="confirmed">Terkonfirmasi</SelectItem>
                            <SelectItem value="in_progress">Sedang Jalan</SelectItem>
                            <SelectItem value="pending_review">Menunggu Verifikasi</SelectItem>
                            <SelectItem value="completed">Selesai</SelectItem>
                            <SelectItem value="cancelled">Dibatalkan</SelectItem>
                        <SelectItem value="needs_reschedule">Perlu Jadwal Ulang</SelectItem>
                        </SelectContent>
                    </Select>
                    <p className="text-[11px] text-slate-400">
                        Status juga bergerak otomatis: assign inspektor → inspektor menerima tugas (Terkonfirmasi)
                        → inspektor mulai inspeksi (Sedang Jalan).
                    </p>
                </div>
                )}

                <div className="space-y-2">
                    <Label>Status Pembayaran</Label>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
                        <span className={cn(
                            "text-sm font-bold",
                            selectedBooking?.payment_status === 'paid' ? "text-green-600" :
                            selectedBooking?.payment_status === 'pending' ? "text-amber-600" :
                            (selectedBooking?.payment_status === 'failed' || selectedBooking?.payment_status === 'expired') ? "text-red-600" :
                            "text-slate-500"
                        )}>
                            {selectedBooking?.payment_status === 'paid' ? 'Lunas (Paid)' :
                             selectedBooking?.payment_status === 'pending' ? 'Pending' :
                             selectedBooking?.payment_status === 'failed' ? 'Gagal' :
                             selectedBooking?.payment_status === 'expired' ? 'Kedaluwarsa' : 'Belum Bayar'}
                        </span>
                        <span className="text-[11px] text-slate-400">Otomatis via Midtrans</span>
                    </div>
                </div>

                <DialogFooter className="pt-4">
                    <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>Batal</Button>
                    <Button type="submit" className="bg-blue-600" disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Simpan Perubahan
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

      <MediaLightbox items={mediaDetail} index={mediaIdx} onClose={() => setMediaIdx(null)} onChange={setMediaIdx} />

      {/* Konfirmasi hapus booking (mode sandbox) */}
      <Dialog open={!!hapusTarget} onOpenChange={(o) => { if (!o && !menghapus) setHapusTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus booking {hapusTarget?.booking_number}?</DialogTitle>
            <DialogDescription>
              Booking beserta hasil inspeksi, foto, pembayaran, refund, ulasan, saldo inspektor, dan notifikasinya akan dihapus permanen dan tidak bisa dikembalikan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHapusTarget(null)} disabled={menghapus}>Batal</Button>
            <Button className="bg-red-600 hover:bg-red-700 gap-2" onClick={hapusBooking} disabled={menghapus}>
              {menghapus ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Hapus Permanen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelTarget} onOpenChange={(o) => { if (!o) setCancelTarget(null); }}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-rose-600">Batalkan Booking</DialogTitle>
            <DialogDescription>
              Booking <b>{cancelTarget?.booking_number}</b> akan dibatalkan. Tindakan ini memberi tahu customer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Alasan (opsional)</Label>
            <Textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Mis. permintaan customer, jadwal tidak tersedia, duplikat…"
              className="rounded-xl min-h-[90px]"
            />
          </div>
          <DialogFooter className="flex gap-2 sm:gap-2">
            <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setCancelTarget(null)}>Kembali</Button>
            <Button className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-700" onClick={confirmCancelBooking} disabled={cancelling}>
              {cancelling ? "Membatalkan…" : "Ya, Batalkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
