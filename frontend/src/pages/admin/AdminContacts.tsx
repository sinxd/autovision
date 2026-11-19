import AdminLayout from "@/components/layout/AdminLayout";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Eye, Trash2, Loader2, Mail, Calendar } from "lucide-react";
import { useState, useEffect } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";

export default function AdminContacts() {
  const [messages, setMessages] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [selectedMessage, setSelectedMessage] = useState<any>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchMessages = async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/admin/contact-messages');
      setMessages(response.data);
    } catch (error) {
      toast.error("Gagal memuat pesan masuk.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMessages();
  }, []);

  const handleOpenDetail = (message: any) => {
    setSelectedMessage(message);
    setIsDetailOpen(true);
  };

  const handleDeleteMessage = async (id: string) => {
    const ok = await confirmDialog({ title: "Hapus Pesan", description: "Hapus pesan masuk ini secara permanen?", confirmText: "Hapus", destructive: true });
    if (!ok) return;
    setIsDeleting(true);
    try {
      await api.delete(`/admin/contact-messages/${id}`);
      toast.success("Pesan berhasil dihapus.");
      setIsDetailOpen(false);
      fetchMessages();
    } catch (error) {
      toast.error("Gagal menghapus pesan.");
    } finally {
      setIsDeleting(false);
    }
  };

  const columns = [
    {
      header: "Tanggal Masuk",
      accessorKey: "created_at",
      cell: (msg: any) => (
        <div className="flex items-center gap-2 text-slate-600 font-medium">
          <Calendar size={14} className="text-slate-400" />
          <span className="text-sm">
            {new Date(msg.created_at).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })}
          </span>
        </div>
      )
    },
    {
      header: "Pengirim",
      accessorKey: "name",
      cell: (msg: any) => (
        <div className="flex flex-col">
          <span className="font-bold text-slate-900">{msg.name}</span>
          <span className="text-xs text-slate-500">{msg.email}</span>
        </div>
      )
    },
    {
      header: "Subjek",
      accessorKey: "subject",
      cell: (msg: any) => <span className="font-medium text-slate-700">{msg.subject}</span>
    },
    {
      header: "Pesan Singkat",
      accessorKey: "message",
      cell: (msg: any) => (
        <span className="text-xs text-slate-500 block truncate max-w-xs">
          {msg.message}
        </span>
      )
    },
    {
      header: "Aksi",
      accessorKey: "id",
      cell: (msg: any) => (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400" onClick={() => handleOpenDetail(msg)}>
            <Eye size={16} />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:text-red-600" onClick={() => handleDeleteMessage(msg.id)}>
            <Trash2 size={16} />
          </Button>
        </div>
      )
    }
  ];

  return (
    <AdminLayout>
      <PageHeader 
        title="Pesan Masuk" 
        subtitle="Kelola pesan hubungi kami yang dikirimkan oleh pengunjung landing page."
      />

      <div className="space-y-4">
        {isLoading ? (
          <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
        ) : (
          <DataTable 
            columns={columns} 
            data={messages} 
            searchPlaceholder="Cari berdasarkan nama atau subjek..." 
            searchKey="subject"
          />
        )}
      </div>

      {/* Detail Message Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-2 text-xs text-blue-600 font-bold bg-blue-50 py-1 px-3 rounded-full w-fit mb-2">
              <Mail size={12} /> Pesan Masuk Hubungi Kami
            </div>
            <DialogTitle className="text-xl font-bold">{selectedMessage?.subject}</DialogTitle>
          </DialogHeader>

          {selectedMessage && (
            <div className="py-4 space-y-4">
              <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 rounded-2xl border text-sm">
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Pengirim</p>
                  <p className="font-bold text-slate-800">{selectedMessage.name}</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Email</p>
                  <p className="font-medium text-blue-600">{selectedMessage.email}</p>
                </div>
                <div className="col-span-2 pt-2 border-t">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Tanggal Masuk</p>
                  <p className="font-medium text-slate-700">
                    {new Date(selectedMessage.created_at).toLocaleDateString('id-ID', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })} WIB
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Isi Pesan</p>
                <div className="bg-white p-4 rounded-2xl border leading-relaxed text-sm text-slate-700 whitespace-pre-wrap max-h-60 overflow-y-auto">
                  {selectedMessage.message}
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex justify-between items-center sm:justify-between gap-2">
            <Button 
              type="button" 
              variant="destructive" 
              onClick={() => handleDeleteMessage(selectedMessage.id)}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Hapus Pesan
            </Button>
            <Button type="button" onClick={() => setIsDetailOpen(false)}>Tutup</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
