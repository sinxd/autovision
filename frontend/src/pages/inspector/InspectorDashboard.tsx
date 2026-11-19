import InspectorLayout from "@/components/layout/InspectorLayout";
import { formatTanggal } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { 
    Calendar, CheckCircle2, ListChecks, 
    ArrowRight, MapPin, Search, Loader2
} from "lucide-react";
import { Link } from "react-router-dom";
import { 
    BarChart, Bar, XAxis, YAxis, 
    CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { getBookings } from "@/lib/bookingService";
import { useState, useEffect } from "react";

const barData = [
  { name: "Jan", total: 10 },
  { name: "Feb", total: 15 },
  { name: "Mar", total: 8 },
  { name: "Apr", total: 22 },
  { name: "May", total: 18 },
  { name: "Jun", total: 25 },
];

export default function InspectorDashboard() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const data = await getBookings();
        setBookings(data);
      } catch (error) {
        console.error("Failed to fetch bookings", error);
      } finally {
        setLoading(false);
      }
    };
    fetchBookings();
  }, []);
  
  // Calculate real chart data based on last 6 months
  const monthlyData = Array.from({ length: 6 }).map((_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (5 - i));
    const monthName = d.toLocaleString('id-ID', { month: 'short' });
    const count = bookings.filter(b => {
        const bDate = new Date(b.created_at);
        return bDate.getMonth() === d.getMonth() && bDate.getFullYear() === d.getFullYear();
    }).length;
    return { name: monthName, total: count };
  });

  const stats = [
    { title: "Tugas Aktif", value: bookings.filter(b => b.status !== 'completed' && b.status !== 'cancelled').length, icon: Calendar, color: "bg-blue-600 shadow-blue-200" },
    { title: "Selesai", value: bookings.filter(b => b.status === 'completed').length, icon: CheckCircle2, color: "bg-green-600 shadow-green-200" },
    { title: "Total Tugas", value: bookings.length, icon: ListChecks, color: "bg-[#0B1B3B] shadow-slate-200" },
  ];

  const today = new Date().toISOString().split('T')[0];
  const todayTasks = bookings.filter(b => {
    if (!b.scheduled_date) return false;
    const d = new Date(b.scheduled_date);
    if (isNaN(d.getTime())) return false;
    const bDate = d.toISOString().split('T')[0];
    return bDate === today && b.status !== 'completed';
  });

  return (
    <InspectorLayout>
      <PageHeader 
        title={`Halo, Pak ${user?.name?.split(' ')[0]}`}
        subtitle="Berikut adalah ringkasan jadwal dan laporan inspeksi Anda."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        {stats.map((stat, i) => (
          <Card key={i} className="border-none shadow-xl shadow-slate-200/50 overflow-hidden relative group">
            <div className={`absolute top-0 right-0 w-32 h-32 ${stat.color} opacity-5 -mr-16 -mt-16 rounded-full group-hover:scale-150 transition-transform duration-500`} />
            <CardContent className="p-8">
              <div className={`${stat.color} w-14 h-14 rounded-2xl text-white flex items-center justify-center mb-6 shadow-xl relative z-10`}>
                <stat.icon size={28} />
              </div>
              <p className="text-slate-500 text-xs font-black uppercase tracking-widest mb-1 relative z-10">{stat.title}</p>
              <h3 className="text-4xl font-black text-slate-900 relative z-10">{stat.value}</h3>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        <Card className="lg:col-span-2 border-none shadow-xl shadow-slate-200/50 rounded-3xl overflow-hidden">
            <div className="p-8 border-b bg-white flex items-center justify-between">
                <h3 className="text-xl font-black text-slate-900">Performa Inspeksi</h3>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">6 Bulan Terakhir</span>
            </div>
            <CardContent className="p-8">
                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={monthlyData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="8 8" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 700 }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 700 }} />
                            <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)' }} />
                            <Bar dataKey="total" radius={[8, 8, 8, 8]}>
                                {monthlyData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={index === 5 ? '#2563eb' : '#e2e8f0'} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </CardContent>
        </Card>

        <div className="space-y-8">
            <div className="flex items-center justify-between">
                <h3 className="text-xl font-black text-slate-900">Jadwal Hari Ini</h3>
                <Link to="/inspector/bookings" className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1">
                    Lihat Semua <ArrowRight size={14} />
                </Link>
            </div>

            <div className="space-y-4">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-12">
                        <Loader2 className="h-10 w-10 text-blue-600 animate-spin mb-4" />
                        <p className="text-slate-500 font-medium text-sm">Memuat tugas...</p>
                    </div>
                ) : todayTasks.length > 0 ? (
                    todayTasks.map((b) => (
                        <Card key={b.id} className="border-none shadow-lg shadow-slate-200/40 rounded-2xl overflow-hidden group hover:-translate-y-1 transition-transform">
                            <CardContent className="p-6">
                                <div className="flex justify-between items-start mb-4">
                                    <StatusBadge status={b.status} />
                                    <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-1 rounded">{b.booking_number}</span>
                                </div>
                                <h4 className="text-lg font-bold text-slate-900 mb-1">{b.brand_name || b.category_name || 'Kendaraan'} {b.model_name || ''}</h4>
                                <div className="flex items-center gap-4 text-xs text-slate-500 font-medium">
                                    <div className="flex items-center gap-1.5"><MapPin size={14} className="text-slate-400" /> {b.city_name}</div>
                                    <div className="flex items-center gap-1.5"><Calendar size={14} className="text-slate-400" /> {formatTanggal(b.scheduled_date, { short: true })}</div>
                                </div>
                                <Link to={`/inspector/inspection/${b.id}`} className="block mt-6">
                                    <Button className="w-full bg-slate-900 hover:bg-black rounded-xl font-bold py-5 h-auto">Mulai Inspeksi</Button>
                                </Link>
                            </CardContent>
                        </Card>
                    ))
                ) : (
                    <div className="bg-slate-100 p-8 rounded-3xl text-center border-2 border-dashed border-slate-200">
                        <CheckCircle2 size={40} className="mx-auto text-slate-300 mb-4" />
                        <p className="text-slate-500 font-bold">Tidak ada jadwal inspeksi untuk hari ini.</p>
                        <p className="text-xs text-slate-400 mt-2 font-medium">Selamat beristirahat atau cek jadwal mendatang.</p>
                    </div>
                )}
            </div>
        </div>
      </div>
    </InspectorLayout>
  );
}
