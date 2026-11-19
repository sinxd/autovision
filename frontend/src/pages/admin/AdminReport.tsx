import AdminLayout from "@/components/layout/AdminLayout";
import { formatTanggal } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Calendar, TrendingUp, Wallet, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useState, useEffect } from "react";
import api from "@/lib/api";
import { toast } from "sonner";

export default function AdminReport() {
  const [bookings, setBookings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/bookings');
      // Only show completed bookings for the report
      const completed = response.data.filter((b: any) => b.status === 'completed');
      setBookings(completed);
    } catch (error) {
      toast.error("Gagal memuat data laporan.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const totalRevenue = bookings.reduce((sum, b) => sum + Number(b.inspection_price || 0), 0);
  const totalTransactions = bookings.length;

  const columns = [
    {
      header: "Tanggal Selesai",
      accessorKey: "scheduled_date",
      cell: (b: any) => formatTanggal(b.scheduled_date, { short: true })
    },
    {
      header: "No. Booking",
      accessorKey: "booking_number",
      cell: (b: any) => <span className="font-bold text-slate-800">{b.booking_number}</span>
    },
    {
      header: "Customer",
      accessorKey: "customer_name"
    },
    {
      header: "Inspektor",
      accessorKey: "inspector_name",
      cell: (b: any) => b.inspector_name || <span className="text-slate-400 italic">N/A</span>
    },
    {
      header: "Kota",
      accessorKey: "city_name"
    },
    {
      header: "Total Harga",
      accessorKey: "inspection_price",
      cell: (b: any) => (
        <span className="font-bold text-slate-900">
            {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(b.inspection_price || 0)}
        </span>
      )
    },
    {
        header: "Status",
        accessorKey: "status",
        cell: () => <span className="px-2 py-1 bg-green-100 text-green-700 rounded-full text-[10px] font-bold uppercase tracking-wider">LUNAS</span>
    }
  ];

  return (
    <AdminLayout>
      <PageHeader 
        title="Laporan Transaksi" 
        subtitle="Analisis performa bisnis dan rangkuman pendapatan dari inspeksi yang telah selesai."
      />

      {isLoading ? (
        <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
      ) : (
        <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <Card className="border-none shadow-sm bg-blue-600 text-white">
                    <CardContent className="p-6">
                        <div className="flex justify-between items-start mb-4">
                            <div className="bg-white/20 p-2 rounded-lg">
                                <Wallet size={20} />
                            </div>
                        </div>
                        {/* Dibedakan dari angka di Dashboard: di sini hanya inspeksi yang
                            SUDAH SELESAI, sedangkan Dashboard menghitung seluruh booking
                            yang sudah lunas (termasuk yang belum dikerjakan). */}
                        <p className="text-blue-100 text-sm font-medium mb-1">Pendapatan dari Inspeksi Selesai</p>
                        <h3 className="text-3xl font-bold tracking-tight">
                            {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(totalRevenue)}
                        </h3>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-white">
                    <CardContent className="p-6">
                        <div className="flex justify-between items-start mb-4">
                            <div className="bg-blue-50 text-blue-600 p-2 rounded-lg">
                                <TrendingUp size={20} />
                            </div>
                        </div>
                        <p className="text-slate-500 text-sm font-medium mb-1">Total Transaksi Selesai</p>
                        <h3 className="text-3xl font-bold tracking-tight text-slate-900">{totalTransactions}</h3>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-white">
                    <CardContent className="p-6">
                        <div className="flex justify-between items-start mb-4">
                            <div className="bg-slate-50 text-slate-600 p-2 rounded-lg">
                                <Calendar size={20} />
                            </div>
                        </div>
                        <p className="text-slate-500 text-sm font-medium mb-1">Periode Laporan</p>
                        <h3 className="text-xl font-bold tracking-tight text-slate-900">
                            {new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                        </h3>
                    </CardContent>
                </Card>
            </div>

            <div className="bg-white rounded-xl shadow-sm border p-6 mb-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                    <h3 className="font-bold text-slate-900">Rincian Transaksi Selesai</h3>
                    <div className="flex items-center gap-2">
                        <div className="flex items-center border rounded-lg px-3 py-2 bg-slate-50 text-sm">
                            <Calendar size={16} className="mr-2 text-slate-400" />
                            <span>Mei 2026</span>
                        </div>
                    </div>
                </div>
                <DataTable columns={columns} data={bookings} searchKey="booking_number" />
            </div>
        </>
      )}
    </AdminLayout>
  );
}
