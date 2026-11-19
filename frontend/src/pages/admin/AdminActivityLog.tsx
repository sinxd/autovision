import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { Activity, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import api from "@/lib/api";

export default function AdminActivityLog() {
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/admin/activity-logs");
      setLogs(res.data || []);
    } catch {
      setLogs([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const formatDate = (d: string) =>
    new Date(d).toLocaleString("id-ID", {
      day: "numeric", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });

  const columns = [
    {
      header: "Waktu",
      accessorKey: "created_at",
      cell: (item: any) => (
        <span className="text-sm text-slate-500 whitespace-nowrap">{formatDate(item.created_at)}</span>
      ),
    },
    {
      header: "Pelaku",
      accessorKey: "user_name",
      cell: (item: any) => (
        <div>
          <p className="font-bold text-slate-800">{item.user_name || "Sistem"}</p>
          {item.user_role && (
            <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">{item.user_role}</span>
          )}
        </div>
      ),
    },
    {
      header: "Aktivitas",
      accessorKey: "action",
      cell: (item: any) => (
        <span className="inline-block text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-full">{item.action}</span>
      ),
    },
    {
      header: "Detail",
      accessorKey: "detail",
      cell: (item: any) => (
        <span className="text-sm text-slate-600">{item.detail || "-"}</span>
      ),
    },
  ];

  return (
    <AdminLayout>
      <PageHeader
        title="Log Aktivitas"
        subtitle="Riwayat tindakan penting yang dilakukan di sistem (audit trail)."
        icon={Activity}
      />

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-blue-500" size={32} />
        </div>
      ) : logs.length === 0 ? (
        <div className="bg-white rounded-2xl border p-12 text-center">
          <Activity size={40} className="mx-auto text-slate-300 mb-3" />
          <h3 className="font-bold text-slate-700">Belum ada aktivitas tercatat</h3>
          <p className="text-sm text-slate-400 mt-1">
            Aktivitas seperti penugasan inspektor, verifikasi inspeksi, dan perubahan data akan muncul di sini.
          </p>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={logs}
          searchPlaceholder="Cari aktivitas atau pelaku..."
          isLoading={false}
        />
      )}
    </AdminLayout>
  );
}
