import CustomerLayout from "@/components/layout/CustomerLayout";
import { formatTanggal, formatTanggalJam, formatJam } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge, PaymentBadge } from "@/components/shared/StatusBadge";
import { 
    Plus, Calendar, MapPin, Clock, Car, User,
    BookOpen, Loader2, Search
} from "lucide-react";
import { Link } from "react-router-dom";
import { getBookings } from "@/lib/bookingService";
import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";

export default function CustomerBooking() {
  const [customerBookings, setCustomerBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Booking yang belum lunas (dan belum dibatalkan) perlu dibayar dulu.
  const belumLunas = (b: any) =>
    b.status !== 'cancelled' && !['paid', 'refund_pending'].includes(b.payment_status);

  // Filter berdasarkan kondisi booking. Status 'pending' dipisah menurut pembayaran,
  // karena booking yang sudah lunas tetap berstatus 'pending' sampai inspektor menerima tugas.
  const STATUS_OPTIONS: { value: string; label: string; cocok: (b: any) => boolean }[] = [
    { value: 'all', label: 'Semua', cocok: () => true },
    { value: 'unpaid', label: 'Belum Dibayar', cocok: belumLunas },
    { value: 'waiting_inspector', label: 'Menunggu Inspektor', cocok: b => b.status === 'pending' && b.payment_status === 'paid' },
    { value: 'confirmed', label: 'Terkonfirmasi', cocok: b => b.status === 'confirmed' },
    { value: 'in_progress', label: 'Berlangsung', cocok: b => b.status === 'in_progress' },
    { value: 'pending_review', label: 'Menunggu Verifikasi', cocok: b => b.status === 'pending_review' },
    { value: 'completed', label: 'Selesai', cocok: b => b.status === 'completed' },
    { value: 'reschedule', label: 'Jadwal Ulang', cocok: b => ['needs_reschedule', 'reschedule_pending'].includes(b.status) },
    { value: 'cancelled', label: 'Dibatalkan', cocok: b => b.status === 'cancelled' },
  ];
  const opsiAktif = STATUS_OPTIONS.find(o => o.value === statusFilter) || STATUS_OPTIONS[0];
  const rupiah = (n: any) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);

  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const data = await getBookings();
        setCustomerBookings(data);
      } catch (error) {
        console.error("Failed to fetch bookings", error);
      } finally {
        setLoading(false);
      }
    };
    fetchBookings();
  }, []);

  const filteredBookings = customerBookings
    .filter(b => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        (b.brand_name || "").toLowerCase().includes(q) ||
        (b.model_name || "").toLowerCase().includes(q) ||
        (b.category_name || "").toLowerCase().includes(q) ||
        (b.booking_number || "").toLowerCase().includes(q) ||
        (b.plate_number || "").toLowerCase().includes(q);
      const matchStatus = opsiAktif.cocok(b);
      return matchSearch && matchStatus;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return (
    <CustomerLayout>
      <PageHeader 
        title="Booking Saya" 
        subtitle="Kelola dan pantau status inspeksi kendaraan Anda."
        actions={
            <Link to="/customer/booking/new">
                <Button className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 h-auto py-3 px-6 rounded-xl shadow-lg shadow-blue-200">
                    <Plus size={18} className="mr-2" /> Booking Baru
                </Button>
            </Link>
        }
      />

      <div className="space-y-6">
          {/* Filters/Search */}
          <div className="space-y-4">
              <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <Input 
                    placeholder="Cari nomor booking, plat nomor, merk atau model..." 
                    className="pl-10 py-6 rounded-xl border-none shadow-sm"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                  {STATUS_OPTIONS.map(opt => {
                      const count = customerBookings.filter(opt.cocok).length;
                      const active = statusFilter === opt.value;
                      return (
                          <button
                              key={opt.value}
                              type="button"
                              onClick={() => setStatusFilter(opt.value)}
                              className={`shrink-0 px-4 py-2 rounded-full text-sm font-bold transition-colors border ${active ? 'bg-blue-600 text-white border-blue-600 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                          >
                              {opt.label}
                              <span className={`ml-2 text-xs ${active ? 'text-blue-100' : 'text-slate-400'}`}>{count}</span>
                          </button>
                      );
                  })}
              </div>
          </div>

          {loading ? (
              <div className="flex flex-col items-center justify-center py-24 bg-white rounded-3xl shadow-sm border border-slate-100">
                  <Loader2 className="h-12 w-12 text-blue-600 animate-spin mb-4" />
                  <p className="text-slate-500 font-medium">Memuat riwayat booking...</p>
              </div>
          ) : filteredBookings.length > 0 ? (
              <div className="grid grid-cols-1 gap-4">
                  {filteredBookings.map((booking) => (
                      <Card key={booking.id} className="border-none shadow-sm overflow-hidden group hover:ring-2 hover:ring-blue-600/10 transition-all rounded-2xl">
                          <CardContent className="p-0">
                              <div className="flex flex-col md:flex-row">
                                  <div className="p-6 flex-1">
                                      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                                          <div>
                                              <span className="text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full uppercase tracking-wider">{booking.booking_number}</span>
                                              <p className="text-[11px] font-medium text-slate-400 mt-2">Dipesan {formatTanggalJam(booking.created_at, { short: true })}</p>
                                          </div>
                                          <StatusBadge status={booking.status} paymentStatus={booking.payment_status ?? null} />
                                      </div>
                                      <h4 className="text-2xl font-black text-slate-900 mb-4">{booking.brand_name || booking.category_name || 'Kendaraan'} {booking.model_name || ''}</h4>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 text-sm text-slate-500">
                                          <div className="flex items-center gap-2">
                                              <Calendar size={16} className="text-blue-500 shrink-0" />
                                              <span className="font-medium">{formatTanggal(booking.scheduled_date, { weekday: true })}</span>
                                          </div>
                                          <div className="flex items-center gap-2">
                                              <Clock size={16} className="text-blue-500 shrink-0" />
                                              <span className="font-medium">Jam {formatJam(booking.scheduled_time)}</span>
                                          </div>
                                          <div className="flex items-center gap-2">
                                              <MapPin size={16} className="text-blue-500 shrink-0" />
                                              <span className="font-medium">{booking.city_name}</span>
                                          </div>
                                          <div className="flex items-center gap-2">
                                              <Car size={16} className="text-blue-500 shrink-0" />
                                              <span className="font-medium">
                                                  {booking.category_name || 'Paket inspeksi'}
                                                  {booking.plate_number ? <> &middot; <span className="uppercase">{booking.plate_number}</span></> : null}
                                              </span>
                                          </div>
                                          <div className="flex items-center gap-2 sm:col-span-2">
                                              <User size={16} className="text-blue-500 shrink-0" />
                                              <span className="font-medium">
                                                  {booking.inspector_name ? <>Inspektor: {booking.inspector_name}</> : <span className="italic text-slate-400">Inspektor belum ditugaskan</span>}
                                              </span>
                                          </div>
                                      </div>
                                  </div>
                                  <div className="bg-slate-50/50 flex flex-col justify-center p-6 border-l md:w-64 text-center md:text-right">
                                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Biaya</p>
                                      <p className="text-2xl font-black text-blue-600">{rupiah(booking.inspection_price)}</p>
                                      <div className="mt-2">
                                          <PaymentBadge status={booking.payment_status} />
                                      </div>
                                      {belumLunas(booking) && booking.payment_deadline && (
                                          <p className="text-[11px] font-medium text-rose-600 mt-1">
                                              Bayar sebelum {formatTanggalJam(booking.payment_deadline, { short: true })}
                                          </p>
                                      )}
                                      {booking.status === 'completed' && (
                                          <Link to={`/customer/booking/${booking.id}/report`} className="mt-4">
                                              <Button className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 font-bold">
                                                  Lihat Hasil Inspeksi
                                              </Button>
                                          </Link>
                                      )}
                                      <Link to={`/customer/booking/${booking.id}`} className={booking.status === 'completed' ? 'mt-2' : 'mt-4'}>
                                          {belumLunas(booking) ? (
                                              <Button className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 font-bold">
                                                  Lihat &amp; Bayar
                                              </Button>
                                          ) : (
                                              <Button variant="outline" className="w-full rounded-xl border-blue-200 text-blue-600 hover:bg-blue-600 hover:text-white transition-all font-bold">
                                                  Lihat Detail
                                              </Button>
                                          )}
                                      </Link>
                                  </div>
                              </div>
                          </CardContent>
                      </Card>
                  ))}
              </div>
          ) : (
              <Card className="border-dashed border-2 bg-white/50 rounded-3xl">
                  <CardContent className="flex flex-col items-center justify-center py-20">
                      <div className="bg-slate-100 p-6 rounded-full mb-6">
                        <BookOpen size={48} className="text-slate-300" />
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Riwayat Kosong</h3>
                      <p className="text-slate-500 font-medium mb-8 text-center max-w-sm">Anda belum melakukan booking inspeksi. Mulai sekarang untuk mendapatkan laporan kondisi mobil terbaik.</p>
                      <Link to="/customer/booking/new">
                          <Button className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 h-auto py-3 px-8 rounded-xl shadow-lg shadow-blue-200 font-bold">
                              Buat Booking Pertama
                          </Button>
                      </Link>
                  </CardContent>
              </Card>
          )}
      </div>
    </CustomerLayout>
  );
}
