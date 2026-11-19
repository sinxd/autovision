import AdminLayout from "@/components/layout/AdminLayout";
import { formatTanggal, formatTanggalJam } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  Users, UserCheck, BookOpen, Clock,
  CheckCircle2, Loader2, FlaskConical
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { useSandbox } from "@/context/SandboxContext";
import {
  LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend
} from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import api from "@/lib/api";
import { Link } from "react-router-dom";

const STATUS_COLORS = ["#f59e0b", "#3b82f6", "#8b5cf6", "#10b981", "#ef4444"];

export default function AdminDashboard() {
  const rupiah = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);
  const [data, setData] = useState<any>(null);
  const [recentBookings, setRecentBookings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { sandbox, setSandbox } = useSandbox();
  const [savingSandbox, setSavingSandbox] = useState(false);

  const toggleSandbox = async (aktif: boolean) => {
    setSavingSandbox(true);
    try {
      await setSandbox(aktif);
      toast.success(aktif
        ? "Mode sandbox menyala: booking hari ini, mulai inspeksi kapan saja, dan simulasi bayar aktif."
        : "Mode sandbox dimatikan. Aturan normal berlaku kembali.");
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal mengubah mode sandbox.");
    } finally {
      setSavingSandbox(false);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, bookingsRes] = await Promise.all([
          api.get('/admin/stats'),
          api.get('/bookings?limit=5')
        ]);
        setData(statsRes.data);
        const sortedByCreated = [...bookingsRes.data].sort(
          (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        setRecentBookings(sortedByCreated.slice(0, 5));
      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  if (isLoading) return <div className="h-screen flex items-center justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>;

  const iconMap: any = {
    "Total Booking": BookOpen,
    "Pending": Clock,
    "Selesai": CheckCircle2,
    "Total Customer": Users,
    "Total Inspektor": UserCheck,
  };

  const styleMap: any = {
    "Total Booking":   { soft: "bg-blue-50 text-blue-600",     bar: "bg-blue-500" },
    "Pending":         { soft: "bg-amber-50 text-amber-600",   bar: "bg-amber-400" },
    "Selesai":         { soft: "bg-green-50 text-green-600",    bar: "bg-green-500" },
    "Total Customer":  { soft: "bg-violet-50 text-violet-600",  bar: "bg-violet-500" },
    "Total Inspektor": { soft: "bg-indigo-50 text-indigo-600",  bar: "bg-indigo-500" },
  };

  return (
    <AdminLayout>
      <PageHeader
        title="Ringkasan Dashboard"
        subtitle="Pantau aktivitas inspeksi dan statistik bisnis Anda."
        actions={
          <div
            className={`px-4 py-2.5 rounded-xl border flex items-center gap-3 text-sm ${sandbox ? "bg-amber-50 border-amber-200" : "bg-white"}`}
            title="Untuk uji coba & screenshot: booking bisa hari ini, inspeksi bisa dimulai kapan saja, dan customer bisa simulasi bayar tanpa Midtrans."
          >
            <FlaskConical size={16} className={sandbox ? "text-amber-600" : "text-slate-400"} />
            <div className="leading-tight">
              <p className="font-bold text-slate-700">Mode Sandbox</p>
              <p className="text-[11px] text-slate-500">{sandbox ? "Menyala — aturan tanggal & pembayaran dilonggarkan" : "Mati — aturan normal"}</p>
            </div>
            <Switch checked={sandbox} disabled={savingSandbox} onCheckedChange={(v: boolean) => toggleSandbox(v)} />
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {data?.summary.map((stat: any, i: number) => {
          const Icon = iconMap[stat.title] || BookOpen;
          const st = styleMap[stat.title] || { soft: "bg-slate-100 text-slate-600", bar: "bg-slate-400" };
          return (
            <Card key={i} className="relative border-none shadow-sm overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className={`absolute inset-x-0 top-0 h-1 ${st.bar}`} />
              <CardContent className="p-6">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${st.soft}`}>
                  <Icon size={20} />
                </div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{stat.title}</p>
                <h3 className="text-3xl font-black text-slate-900 tracking-tight">{stat.value}</h3>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
        {/* Chart */}
        <Card className="lg:col-span-2 border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Grafik Booking Per Bulan</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data?.chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="total"
                    stroke="#2563eb"
                    strokeWidth={4}
                    dot={{ r: 4, strokeWidth: 2, fill: '#fff' }}
                    activeDot={{ r: 8, strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Recently Activities */}
        <Card className="border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Aktivitas Terbaru</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {data?.recentActivities.map((act: any, i: number) => (
                <div key={i} className="flex gap-4">
                  <div className="w-2 h-2 rounded-full bg-blue-500 mt-2 shrink-0"></div>
                  <div>
                    <p className="text-sm font-medium text-slate-900 leading-none">{act.title}</p>
                    <p className="text-xs text-slate-500 mt-1">{act.message}</p>
                    <p className="text-[10px] text-slate-400 mt-2 font-medium uppercase">{formatTanggalJam(act.created_at)}</p>
                  </div>
                </div>
              ))}
              {data?.recentActivities.length === 0 && (
                <p className="text-sm text-slate-500 text-center py-10">Belum ada aktivitas.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pendapatan & Distribusi Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
        {/* Grafik Pendapatan Per Bulan */}
        <Card className="lg:col-span-2 border-none shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Pendapatan Per Bulan</CardTitle>
            <div className="text-right">
              <p className="text-[10px] text-slate-400 uppercase font-bold">Pendapatan (Booking Lunas)</p>
              <p className="text-lg font-black text-emerald-600">{rupiah(data?.totalRevenue || 0)}</p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.revenueData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }}
                    tickFormatter={(v) => v >= 1e6 ? `${(v / 1e6).toFixed(0)}jt` : v} />
                  <Tooltip
                    formatter={(v: any) => [rupiah(Number(v)), 'Pendapatan']}
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  />
                  <Bar dataKey="total" fill="#10b981" radius={[8, 8, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Distribusi Status Booking */}
        <Card className="border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Distribusi Status Booking</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.statusDist}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={3}
                  >
                    {(data?.statusDist || []).map((_: any, i: number) => (
                      <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px' }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
      <Card className="border-none shadow-sm overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between border-b bg-white">
          <CardTitle className="text-lg">Booking Terbaru</CardTitle>
          <Link to="/admin/bookings">
            <Button variant="outline" size="sm">Lihat Semua</Button>
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50/50">
              <TableRow>
                <TableHead className="font-bold py-4">No. Booking</TableHead>
                <TableHead className="font-bold">Customer</TableHead>
                <TableHead className="font-bold">Mobil</TableHead>
                <TableHead className="font-bold">Kota</TableHead>
                <TableHead className="font-bold">Waktu Booking</TableHead>
                <TableHead className="font-bold text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentBookings.map((booking) => (
                <TableRow key={booking.id} className="hover:bg-slate-50/50 transition-colors">
                  <TableCell className="font-medium text-blue-600">{booking.booking_number}</TableCell>
                  <TableCell className="font-medium">{booking.customer_name}</TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium text-slate-900">{booking.brand_name || booking.category_name || 'Kendaraan'} {booking.model_name || ''}</span>
                      <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">{[booking.car_year, booking.car_color].filter(Boolean).join(' • ') || booking.category_name || '-'}</span>
                    </div>
                  </TableCell>
                  <TableCell>{booking.city_name}</TableCell>
                  <TableCell>{formatTanggalJam(booking.created_at)}</TableCell>
                  <TableCell className="text-center">
                    <StatusBadge status={booking.status} />
                  </TableCell>
                </TableRow>
              ))}
              {recentBookings.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-slate-500 font-medium">Belum ada booking terbaru.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
