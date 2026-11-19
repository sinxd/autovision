import AdminLayout from "@/components/layout/AdminLayout";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Plus, Edit2, Trash2, Wrench, Loader2, Phone, XCircle } from "lucide-react";
import { JudulMenu } from "@/components/shared/JudulMenu";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useState, useEffect } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const emptyForm = { name: '', city_id: '', address: '', phone: '', specialization: '', vehicle_type: 'semua' };

export default function AdminWorkshops() {
  const [workshops, setWorkshops] = useState<any[]>([]);
  const [cities, setCities] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [formData, setFormData] = useState<any>(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter & urutan dari judul kolom tabel.
  const [kotaFilter, setKotaFilter] = useState("all");
  const [spesFilter, setSpesFilter] = useState("all");
  const [jenisFilter, setJenisFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [urut, setUrut] = useState("default");

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [wsRes, cityRes] = await Promise.all([
        api.get('/master/workshops/all'),
        api.get('/master/cities'),
      ]);
      setWorkshops(wsRes.data);
      setCities(cityRes.data);
    } catch (error) {
      toast.error("Gagal memuat data bengkel.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleOpenModal = (w?: any) => {
    if (w) {
      setEditing(w);
      setFormData({
        name: w.name || '',
        city_id: w.city_id?.toString() || '',
        address: w.address || '',
        phone: w.phone || '',
        specialization: w.specialization || '',
        vehicle_type: w.vehicle_type || 'semua',
      });
    } else {
      setEditing(null);
      setFormData(emptyForm);
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (editing) {
        await api.put(`/master/workshops/${editing.id}`, formData);
        toast.success("Bengkel berhasil diperbarui.");
      } else {
        await api.post('/master/workshops', formData);
        toast.success("Bengkel berhasil ditambahkan.");
      }
      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal menyimpan data.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await confirmDialog({ title: "Hapus Bengkel", description: "Yakin ingin menghapus bengkel ini?", confirmText: "Hapus", destructive: true });
    if (!ok) return;
    try {
      await api.delete(`/master/workshops/${id}`);
      toast.success("Bengkel dihapus.");
      fetchData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal menghapus.");
    }
  };

  const handleToggle = async (id: string, current: number) => {
    try {
      await api.patch(`/master/workshops/${id}/status`, { is_active: current === 1 ? 0 : 1 });
      toast.success("Status diperbarui.");
      fetchData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal memperbarui status.");
    }
  };

  const vehicleLabel = (t: string) => t === 'mobil' ? 'Mobil' : t === 'motor' ? 'Motor' : 'Mobil & Motor';

  // Spesialisasi diisi bebas oleh admin, jadi pilihan filter diambil dari data
  // (tanpa membedakan huruf besar/kecil). '' = belum diisi.
  const kunciSpes = (v: any) => String(v || '').trim().toLowerCase();
  const opsiSpes: [string, string][] = Array.from(
    new Map<string, string>(
      workshops.map((w): [string, string] => [kunciSpes(w.specialization), String(w.specialization || '').trim() || 'Belum diisi'])
    ).entries()
  ).sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : a[1].localeCompare(b[1], 'id')))
   .map(([k, l]): [string, string] => [k === '' ? '__kosong' : k, l]);

  const tampil = workshops
    .filter((w) => {
      if (kotaFilter === 'none' && w.city_id) return false;
      if (!['all', 'none'].includes(kotaFilter) && String(w.city_id) !== kotaFilter) return false;
      if (spesFilter !== 'all' && (kunciSpes(w.specialization) || '__kosong') !== spesFilter) return false;
      if (jenisFilter !== 'all' && (w.vehicle_type || 'semua') !== jenisFilter) return false;
      if (statusFilter !== 'all' && String(w.is_active ? 1 : 0) !== statusFilter) return false;
      return true;
    })
    .map((w) => ({ ...w, _cari: [w.name, w.address, w.phone, w.city_name, w.specialization].filter(Boolean).join(' ') }))
    .sort((a, b) => {
      if (urut === 'nama_asc' || urut === 'nama_desc') {
        const r = String(a.name || '').localeCompare(String(b.name || ''), 'id', { sensitivity: 'base' });
        return urut === 'nama_desc' ? -r : r;
      }
      return 0; // bawaan: urutan dari server
    });

  const adaFilter = [kotaFilter, spesFilter, jenisFilter, statusFilter].some((v) => v !== 'all') || urut !== 'default';
  const resetFilter = () => {
    setKotaFilter('all'); setSpesFilter('all'); setJenisFilter('all'); setStatusFilter('all'); setUrut('default');
  };

  const columns = [
    {
      header: <JudulMenu label="Nama Bengkel" bagian={[{
        judul: 'Urutkan', nilai: urut, ubah: setUrut,
        opsi: [['default', 'Bawaan'], ['nama_asc', 'Nama A–Z'], ['nama_desc', 'Nama Z–A']],
      }]} />,
      accessorKey: "name",
      cell: (w: any) => (
        <div className="flex items-center gap-3">
          <div className="bg-blue-50 p-2 rounded-lg text-blue-600"><Wrench size={18} /></div>
          <div className="min-w-0">
            <p className="font-bold text-slate-900">{w.name}</p>
            <p className="text-xs text-slate-400 truncate max-w-[16rem]">{w.address || '-'}</p>
          </div>
        </div>
      )
    },
    {
      header: <JudulMenu label="Kota" bagian={[{
        judul: 'Kota', nilai: kotaFilter, ubah: setKotaFilter,
        opsi: [['all', 'Semua Kota'],
               ...cities.map((c: any): [string, string] => [String(c.id), c.name]),
               ...(workshops.some((w) => !w.city_id) ? [['none', 'Belum diisi'] as [string, string]] : [])],
      }]} />,
      accessorKey: "city_name",
      cell: (w: any) => <span className="text-slate-600">{w.city_name || '-'}</span>
    },
    {
      header: <JudulMenu label="Spesialisasi" bagian={[{
        judul: 'Spesialisasi', nilai: spesFilter, ubah: setSpesFilter,
        opsi: [['all', 'Semua Spesialisasi'], ...opsiSpes],
      }]} />,
      accessorKey: "specialization",
      cell: (w: any) => w.specialization
        ? <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-100">{w.specialization}</Badge>
        : <span className="text-xs italic text-slate-400">Belum diisi</span>
    },
    {
      header: "Kontak",
      accessorKey: "phone",
      cell: (w: any) => (
        <span className="text-sm text-slate-600 flex items-center gap-1.5">
          <Phone size={13} /> {w.phone || '-'}
        </span>
      )
    },
    {
      header: <JudulMenu label="Jenis" bagian={[{
        judul: 'Jenis kendaraan', nilai: jenisFilter, ubah: setJenisFilter,
        opsi: [['all', 'Semua Jenis'], ['mobil', 'Mobil'], ['motor', 'Motor'], ['semua', 'Mobil & Motor']],
      }]} />,
      accessorKey: "vehicle_type",
      cell: (w: any) => <Badge variant="outline">{vehicleLabel(w.vehicle_type)}</Badge>
    },
    {
      header: <JudulMenu label="Status" bagian={[{
        judul: 'Status', nilai: statusFilter, ubah: setStatusFilter,
        opsi: [['all', 'Semua Status'], ['1', 'Aktif'], ['0', 'Nonaktif']],
      }]} />,
      accessorKey: "is_active",
      cell: (w: any) => (
        <div className="flex items-center gap-2">
          <Switch checked={w.is_active === 1} onCheckedChange={() => handleToggle(w.id, w.is_active)} />
          <Badge variant="outline" className={w.is_active ? "bg-green-50 text-green-700 border-green-100" : "bg-slate-50 text-slate-500 border-slate-100"}>
            {w.is_active ? "AKTIF" : "NONAKTIF"}
          </Badge>
        </div>
      )
    },
    {
      header: "Aksi",
      accessorKey: "id",
      cell: (w: any) => (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400" onClick={() => handleOpenModal(w)}><Edit2 size={14} /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:text-red-600" onClick={() => handleDelete(w.id)}><Trash2 size={14} /></Button>
        </div>
      )
    }
  ];

  return (
    <AdminLayout>
      <PageHeader
        title="Manajemen Bengkel"
        subtitle="Kelola daftar bengkel rekomendasi untuk pelanggan."
        actions={
          <>
            {/* Filter & urutan ada di judul kolom; tombol ini mengembalikan semuanya. */}
            {adaFilter && (
              <Button variant="outline" className="bg-white gap-2" onClick={resetFilter}>
                <XCircle size={16} /> Hapus Filter
              </Button>
            )}
            <Button className="bg-blue-600" onClick={() => handleOpenModal()}>
              <Plus size={18} className="mr-2" /> Tambah Bengkel
            </Button>
          </>
        }
      />

      {isLoading ? (
        <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
      ) : (
        <DataTable
          columns={columns}
          data={tampil}
          searchPlaceholder="Cari nama, alamat, atau telepon..."
          searchKey="_cari"
          resetKey={[kotaFilter, spesFilter, jenisFilter, statusFilter, urut].join('|')}
        />
      )}

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Bengkel' : 'Tambah Bengkel Baru'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nama Bengkel</Label>
              <Input value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Contoh: Bengkel Auto Prima" required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Kota</Label>
                <Select value={formData.city_id} onValueChange={v => setFormData({ ...formData, city_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih kota">
                      {cities.find(c => c.id.toString() === formData.city_id)?.name || 'Pilih kota'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {cities.map(c => <SelectItem key={c.id} value={c.id.toString()}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Jenis Kendaraan</Label>
                <Select value={formData.vehicle_type} onValueChange={v => setFormData({ ...formData, vehicle_type: v })}>
                  <SelectTrigger>
                    <SelectValue>
                      {({ semua: 'Mobil & Motor', mobil: 'Mobil', motor: 'Motor' } as Record<string, string>)[formData.vehicle_type] || 'Mobil & Motor'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="semua">Mobil & Motor</SelectItem>
                    <SelectItem value="mobil">Mobil</SelectItem>
                    <SelectItem value="motor">Motor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Alamat</Label>
              <Input value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} placeholder="Jl. ..." />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2 col-span-1">
                <Label>Telepon</Label>
                <Input value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} placeholder="031-..." />
              </div>
              <div className="space-y-2 col-span-1">
                <Label>Spesialisasi</Label>
                <Input value={formData.specialization} onChange={e => setFormData({ ...formData, specialization: e.target.value })} placeholder="Mesin / Kelistrikan / AC / Kaki-kaki / Body Repair" />
                <p className="text-[11px] text-slate-400">
                  Dipakai untuk mencocokkan bengkel dengan temuan inspeksi.
                  Isi salah satu: Mesin, Kelistrikan, AC, Kaki-kaki, Body Repair, atau Umum.
                </p>
              </div>
            </div>
            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Batal</Button>
              <Button type="submit" className="bg-blue-600" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? 'Simpan Perubahan' : 'Tambah Bengkel'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
