import CustomerLayout from "@/components/layout/CustomerLayout";
import { formatTanggal } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { 
    BookOpen, Clock, CheckCircle2, XCircle, 
    Plus, ArrowRight, Calendar, MapPin, Search,
    Loader2
} from "lucide-react";
import { Link } from "react-router-dom";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getBookings } from "@/lib/bookingService";
import { useState, useEffect } from "react";

export default function CustomerDashboard() {
  const { user } = useAuth();
  const [customerBookings, setCustomerBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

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
  
  const stats = [
    { title: "Total Booking", value: customerBookings.length, icon: BookOpen, soft: "bg-blue-50 text-blue-600", bar: "bg-blue-500" },
    { title: "Pending", value: customerBookings.filter(b => b.status === 'pending').length, icon: Clock, soft: "bg-amber-50 text-amber-600", bar: "bg-amber-400" },
    { title: "Selesai", value: customerBookings.filter(b => b.status === 'completed').length, icon: CheckCircle2, soft: "bg-green-50 text-green-600", bar: "bg-green-500" },
    { title: "Dibatalkan", value: customerBookings.filter(b => b.status === 'cancelled').length, icon: XCircle, soft: "bg-red-50 text-red-600", bar: "bg-red-500" },
  ];

  return (
    <CustomerLayout>
      <PageHeader 
        title={`Halo, ${user?.name?.split(' ')[0]}!`}
        subtitle="Selamat datang kembali. Cek status inspeksi mobil Anda di sini."
        actions={
            <Link to="/customer/booking">
                <Button className="bg-blue-600 hover:bg-blue-700 h-auto py-3 px-6 rounded-xl shadow-lg shadow-blue-200">
                    <Plus size={18} className="mr-2" /> Booking Baru
                </Button>
            </Link>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {stats.map((stat, i) => (
          <Card key={i} className="relative overflow-hidden border-none shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
            <div className={`absolute inset-x-0 top-0 h-1 ${stat.bar}`} />
            <CardContent className="p-6">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${stat.soft}`}>
                <stat.icon size={20} />
              </div>
              <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">{stat.title}</p>
              <h3 className="text-3xl font-black text-slate-900">{stat.value}</h3>
            </CardContent>
          </Card>
        ))}
      </div>

      {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
              <Loader2 className="h-12 w-12 text-blue-600 animate-spin mb-4" />
              <p className="text-slate-500 font-medium">Memuat data booking...</p>
          </div>
      ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Main List */}
              <div className="lg:col-span-2 space-y-6">
                  <div className="flex items-center justify-between mb-2">
                      <h3 className="text-lg font-bold text-slate-900">Booking Terbaru</h3>
                      <Link to="/customer/booking" className="text-sm font-bold text-blue-600 hover:underline">Lihat Semua</Link>
                  </div>

                  {customerBookings.length > 0 ? (
                      <div className="space-y-4">
                          {customerBookings.map((booking) => (
                              <Card key={booking.id} className="border-none shadow-sm overflow-hidden group hover:ring-2 hover:ring-blue-600/10 transition-all">
                                  <CardContent className="p-0">
                                      <div className="flex flex-col sm:flex-row">
                                          <div className="p-6 flex-1">
                                              <div className="flex items-center justify-between mb-4">
                                                  <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded">{booking.booking_number}</span>
                                                  <StatusBadge status={booking.status} />
                                              </div>
                                              <h4 className="text-xl font-bold text-slate-900 mb-2">{booking.brand_name || booking.category_name || 'Kendaraan'} {booking.model_name || ''}</h4>
                                              <div className="grid grid-cols-2 gap-y-3 gap-x-4">
                                                  <div className="flex items-center gap-2 text-slate-500 text-sm">
                                                      <Calendar size={14} />
                                                      <span>{formatTanggal(booking.scheduled_date, { short: true })}</span>
                                                  </div>
                                                  <div className="flex items-center gap-2 text-slate-500 text-sm">
                                                      <MapPin size={14} />
                                                      <span className="truncate">{booking.city_name}</span>
                                                  </div>
                                              </div>
                                          </div>
                                          <div className="bg-slate-50 flex flex-col justify-center p-6 border-l sm:w-48 text-center sm:text-right">
                                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Estimasi Harga</p>
                                              <p className="text-lg font-black text-slate-900">
                                                {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(booking.inspection_price)}
                                              </p>
                                              <Link to={`/customer/booking/${booking.id}`}>
                                                  <Button variant="ghost" size="sm" className="mt-4 text-xs font-bold text-blue-600 hover:bg-white">
                                                      Detail <ArrowRight size={14} className="ml-1" />
                                                  </Button>
                                              </Link>
                                          </div>
                                      </div>
                                  </CardContent>
                              </Card>
                          ))}
                      </div>
                  ) : (
                      <Card className="border-dashed border-2 bg-transparent">
                          <CardContent className="flex flex-col items-center justify-center py-12">
                              <div className="bg-slate-100 p-4 rounded-full mb-4">
                                <BookOpen size={32} className="text-slate-400" />
                              </div>
                              <p className="text-slate-500 font-medium">Belum ada booking aktif</p>
                              <Link to="/customer/booking" className="mt-4">
                                  <Button variant="outline">Mulai Booking Sekarang</Button>
                              </Link>
                          </CardContent>
                      </Card>
                  )}
              </div>

          {/* Sidebar / Quick Tips */}
          <div className="space-y-6">
              <Card className="border-none shadow-sm overflow-hidden">
                  <div
                    className="px-6 py-5 text-white"
                    style={{ background: "radial-gradient(120% 120% at 0% 0%, #1E3A8A 0%, #0B1B3B 100%)" }}
                  >
                      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-sky-300 mb-1">Panduan</p>
                      <h3 className="text-lg font-bold">Tips Inspeksi</h3>
                  </div>
                  <CardContent className="space-y-4 pt-5">
                    {[
                        "Pastikan lokasi inspeksi cukup terang dan lapang.",
                        "Siapkan STNK dan BPKB jika memungkinkan.",
                        "Beritahu pemilik kendaraan jadwal kedatangan inspektor."
                    ].map((tip, i) => (
                        <div key={i} className="flex gap-3">
                            <CheckCircle2 size={16} className="text-blue-600 shrink-0 mt-0.5" />
                            <p className="text-xs text-slate-500 leading-relaxed">{tip}</p>
                        </div>
                    ))}
                  </CardContent>
              </Card>
              </div>
          </div>
      )}
    </CustomerLayout>
  );
}
