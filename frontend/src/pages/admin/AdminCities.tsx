import AdminLayout from "@/components/layout/AdminLayout";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Plus, Edit2, Trash2, MapPin, Loader2, Users, Mail, Phone, Star } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminCities() {
  const [cities, setCities] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCity, setEditingCity] = useState<any>(null);
  const [formData, setFormData] = useState({ name: '', province: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchCities = async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/master/cities');
      setCities(response.data);
    } catch (error) {
      toast.error("Gagal memuat daftar kota.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCities();
  }, []);

  const handleOpenModal = (city?: any) => {
    if (city) {
        setEditingCity(city);
        setFormData({ name: city.name, province: city.province });
    } else {
        setEditingCity(null);
        setFormData({ name: '', province: '' });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
        if (editingCity) {
            await api.put(`/master/cities/${editingCity.id}`, formData);
            toast.success("Kota berhasil diperbarui.");
        } else {
            await api.post('/master/cities', formData);
            toast.success("Kota berhasil ditambahkan.");
        }
        setIsModalOpen(false);
        fetchCities();
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal menyimpan data.");
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleDeleteCity = async (id: string) => {
    const ok = await confirmDialog({ title: "Hapus Kota", description: "Apakah Anda yakin ingin menghapus kota ini?", confirmText: "Hapus", destructive: true });
    if (!ok) return;
    try {
        await api.delete(`/master/cities/${id}`);
        toast.success("Kota berhasil dihapus.");
        fetchCities();
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal menghapus kota.");
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: number) => {
    try {
        const newStatus = currentStatus === 1 ? 0 : 1;
        await api.patch(`/master/cities/${id}/status`, { is_active: newStatus });
        toast.success("Status kota diperbarui.");
        fetchCities();
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal memperbarui status.");
    }
  };

  // ── Daftar inspektor per kota ───────────────────────────────────────────
  const [inspOpen, setInspOpen] = useState(false);
  const [inspCity, setInspCity] = useState<any>(null);
  const [inspList, setInspList] = useState<any[]>([]);
  const [inspLoading, setInspLoading] = useState(false);

  const bukaInspektor = async (city: any) => {
    setInspCity(city);
    setInspOpen(true);
    setInspLoading(true);
    setInspList([]);
    try {
      const res = await api.get(`/master/cities/${city.id}/inspectors`);
      setInspList(res.data || []);
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal memuat daftar inspektor.");
    } finally {
      setInspLoading(false);
    }
  };

  const columns = [
    {
      header: "Nama Kota",
      accessorKey: "name",
      cell: (city: any) => (
        <div className="flex items-center gap-3">
            <div className="bg-slate-100 p-2 rounded-lg text-slate-500">
                <MapPin size={18} />
            </div>
            <span className="font-bold text-slate-900">{city.name}</span>
        </div>
      )
    },
    {
      header: "Provinsi",
      accessorKey: "province",
      cell: (city: any) => <span className="text-slate-600">{city.province}</span>
    },
    {
      // Jumlah inspektor aktif di kota tsb; diklik untuk melihat daftarnya.
      header: "Inspektor",
      accessorKey: "inspector_count",
      cell: (city: any) => {
        const n = Number(city.inspector_count || 0);
        return (
          <button
            type="button"
            onClick={() => bukaInspektor(city)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-bold transition-colors ${
              n > 0
                ? "bg-blue-50 text-blue-700 hover:bg-blue-100"
                : "bg-amber-50 text-amber-700 hover:bg-amber-100"
            }`}
            title="Lihat daftar inspektor di kota ini"
          >
            <Users size={14} />
            {n > 0 ? `${n} inspektor` : "Belum ada"}
          </button>
        );
      }
    },
    {
      header: "Status Layanan",
      accessorKey: "active",
      cell: (city: any) => (
        <div className="flex items-center gap-3">
            <Switch 
                checked={city.is_active === 1} 
                onCheckedChange={() => handleToggleStatus(city.id, city.is_active)}
            />
            <Badge variant="outline" className={city.is_active ? "bg-green-50 text-green-700 border-green-100" : "bg-slate-50 text-slate-500 border-slate-100"}>
                {city.is_active ? "AKTIF" : "NONAKTIF"}
            </Badge>
        </div>
      )
    },
    {
      header: "Aksi",
      accessorKey: "id",
      cell: (city: any) => (
        <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400" onClick={() => handleOpenModal(city)}>
                <Edit2 size={14} />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:text-red-600" onClick={() => handleDeleteCity(city.id)}>
                <Trash2 size={14} />
            </Button>
        </div>
      )
    }
  ];

  return (
    <AdminLayout>
      <PageHeader 
        title="Manajemen Kota" 
        subtitle="Kelola wilayah cakupan layanan inspeksi kendaraan."
        actions={
            <Button className="bg-blue-600" onClick={() => handleOpenModal()}>
                <Plus size={18} className="mr-2" /> Tambah Kota
            </Button>
        }
      />

      {isLoading ? (
          <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
      ) : (
        <DataTable 
          columns={columns} 
          data={cities} 
          searchPlaceholder="Cari kota..." 
          searchKey="name"
        />
      )}

      {/* City Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{editingCity ? 'Edit Kota' : 'Tambah Kota Baru'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="city-name">Nama Kota</Label>
                    <Input 
                        id="city-name" 
                        value={formData.name} 
                        onChange={e => setFormData({...formData, name: e.target.value})}
                        placeholder="Contoh: Surabaya"
                        required 
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="province">Provinsi</Label>
                    <Input 
                        id="province" 
                        value={formData.province} 
                        onChange={e => setFormData({...formData, province: e.target.value})}
                        placeholder="Contoh: Jawa Timur"
                        required 
                    />
                </div>
                <DialogFooter className="pt-4">
                    <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Batal</Button>
                    <Button type="submit" className="bg-blue-600" disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {editingCity ? 'Simpan Perubahan' : 'Tambah Kota'}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

      {/* ── Daftar inspektor yang bertugas di kota terpilih ── */}
      <Dialog open={inspOpen} onOpenChange={setInspOpen}>
        <DialogContent className="max-w-lg rounded-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              <MapPin size={18} className="text-blue-600" />
              Inspektor di {inspCity?.name}
            </DialogTitle>
          </DialogHeader>

          {inspLoading ? (
            <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={28} /></div>
          ) : inspList.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-500">Belum ada inspektor yang bertugas di kota ini.</p>
              <p className="text-xs text-slate-400">
                Tetapkan kota bertugas inspektor melalui halaman Manajemen User.
                Selama kota belum ditentukan, inspektor dapat ditugaskan ke kota mana pun.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {inspList.map((i: any) => (
                <div key={i.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">{i.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {i.avg_rating && (
                        <span className="flex items-center gap-0.5 text-xs font-bold text-amber-600">
                          <Star size={12} className="fill-amber-400 text-amber-400" />{i.avg_rating}
                        </span>
                      )}
                      <Badge variant="outline" className={i.is_active ? "bg-green-50 text-green-700 border-green-100" : "bg-slate-50 text-slate-500"}>
                        {i.is_active ? "AKTIF" : "NONAKTIF"}
                      </Badge>
                    </div>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {i.email && <p className="text-xs text-slate-500 flex items-center gap-1.5"><Mail size={11} />{i.email}</p>}
                    {i.phone && <p className="text-xs text-slate-500 flex items-center gap-1.5"><Phone size={11} />{i.phone}</p>}
                    <p className="text-xs text-slate-400">{Number(i.tugas_aktif || 0)} tugas sedang berjalan</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
