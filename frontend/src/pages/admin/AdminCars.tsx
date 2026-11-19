import AdminLayout from "@/components/layout/AdminLayout";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Plus, Edit2, Trash2, Loader2, Car, Bike, Settings2, Palette } from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminCars() {
  const [brands, setBrands] = useState<any[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<any>(null);
  const [formData, setFormData] = useState({ name: '', inspection_price: 0, vehicle_type: 'mobil' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchBrands = async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/master/brands');
      setBrands(response.data);
    } catch (error) {
      toast.error("Gagal memuat daftar merk.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBrands();
  }, []);

  const handleOpenModal = (brand?: any) => {
    if (brand) {
        setEditingBrand(brand);
        setFormData({ 
            name: brand.name, 
            inspection_price: brand.inspection_price || 0,
            vehicle_type: brand.vehicle_type || 'mobil'
        });
    } else {
        setEditingBrand(null);
        setFormData({ name: '', inspection_price: 0, vehicle_type: 'mobil' });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
        const payload = { 
            name: formData.name, 
            inspection_price: Number(formData.inspection_price),
            vehicle_type: formData.vehicle_type
        };
        
        if (editingBrand) {
            await api.put(`/master/brands/${editingBrand.id}`, payload);
            toast.success("Merk berhasil diperbarui.");
        } else {
            await api.post('/master/brands', payload);
            toast.success("Merk berhasil ditambahkan.");
        }
        setIsModalOpen(false);
        fetchBrands();
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal menyimpan data.");
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleDeleteBrand = async (id: string) => {
    const ok = await confirmDialog({ title: "Hapus Merk", description: "Hapus merk ini? Model dan warna terkait mungkin terpengaruh.", confirmText: "Hapus", destructive: true });
    if (!ok) return;
    try {
        await api.delete(`/master/brands/${id}`);
        toast.success("Merk berhasil dihapus.");
        fetchBrands();
    } catch (error) {
        toast.error("Gagal menghapus merk.");
    }
  };

  const columns = [
    {
      header: "Merk Kendaraan",
      accessorKey: "name",
      cell: (brand: any) => (
        <div className="flex items-center gap-3">
            <div className={cn(
              "w-10 h-10 rounded-lg flex items-center justify-center",
              brand.vehicle_type === 'motor' ? "bg-emerald-50 text-emerald-600" : "bg-blue-50 text-blue-600"
            )}>
                {brand.vehicle_type === 'motor' ? <Bike size={20} /> : <Car size={20} />}
            </div>
            <span className="font-bold text-slate-900">{brand.name}</span>
        </div>
      )
    },
    {
      header: "Tipe",
      accessorKey: "vehicle_type",
      cell: (brand: any) => (
        <span className={cn(
          "px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider",
          brand.vehicle_type === 'motor' 
            ? "bg-emerald-50 text-emerald-700 border border-emerald-200" 
            : "bg-blue-50 text-blue-700 border border-blue-200"
        )}>
          {brand.vehicle_type === 'motor' ? 'Motor' : 'Mobil'}
        </span>
      )
    },
    {
      header: "Harga Inspeksi Dasar",
      accessorKey: "inspection_price",
      cell: (brand: any) => (
        <span className="font-semibold text-slate-700">
            {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(brand.inspection_price || 0)}
        </span>
      )
    },
    {
      header: "Aksi",
      accessorKey: "id",
      cell: (brand: any) => (
        <div className="flex items-center gap-2">
            <Link to={`/admin/car-models/${brand.id}`}>
                <Button variant="outline" size="sm" className="h-8 border-blue-100 text-blue-600 hover:bg-blue-50">
                    <Settings2 size={14} className="mr-1" /> Model
                </Button>
            </Link>
            <Link to={`/admin/car-colors/${brand.id}`}>
                <Button variant="outline" size="sm" className="h-8 border-purple-100 text-purple-600 hover:bg-purple-50">
                    <Palette size={14} className="mr-1" /> Warna
                </Button>
            </Link>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400" onClick={() => handleOpenModal(brand)}>
                <Edit2 size={14} />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:text-red-600" onClick={() => handleDeleteBrand(brand.id)}>
                <Trash2 size={14} />
            </Button>
        </div>
      )
    }
  ];

  return (
    <AdminLayout>
      <PageHeader 
        title="Manajemen Kendaraan" 
        subtitle="Kelola data merk kendaraan (mobil & motor) dan harga dasar layanan inspeksi."
        actions={
            <Button className="bg-blue-600" onClick={() => handleOpenModal()}>
                <Plus size={18} className="mr-2" /> Tambah Merk
            </Button>
        }
      />

      <div className="space-y-4">
        {isLoading ? (
            <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
        ) : (
            <>
                <div className="flex items-center gap-2">
                    {[
                        { key: 'all', label: `Semua (${brands.length})` },
                        { key: 'mobil', label: `Mobil (${brands.filter(b => b.vehicle_type !== 'motor').length})` },
                        { key: 'motor', label: `Motor (${brands.filter(b => b.vehicle_type === 'motor').length})` },
                    ].map(t => (
                        <button
                            key={t.key}
                            onClick={() => setTypeFilter(t.key)}
                            className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
                                typeFilter === t.key
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                <DataTable 
                    columns={columns} 
                    data={brands.filter(b =>
                        typeFilter === 'all' ? true :
                        typeFilter === 'motor' ? b.vehicle_type === 'motor' :
                        b.vehicle_type !== 'motor'
                    )} 
                    searchPlaceholder="Cari merk kendaraan..." 
                    searchKey="name"
                />
            </>
        )}
      </div>

      {/* Brand Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{editingBrand ? 'Edit Merk' : 'Tambah Merk Baru'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="brand-name">Nama Merk</Label>
                    <Input 
                        id="brand-name" 
                        value={formData.name} 
                        onChange={e => setFormData({...formData, name: e.target.value})}
                        placeholder="Contoh: Toyota atau Honda"
                        required 
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="brand-type">Tipe Kendaraan</Label>
                    <select
                        id="brand-type"
                        value={formData.vehicle_type}
                        onChange={e => setFormData({...formData, vehicle_type: e.target.value})}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        required
                    >
                        <option value="mobil">Mobil</option>
                        <option value="motor">Motor</option>
                    </select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="brand-price">Harga Inspeksi Dasar (IDR)</Label>
                    <Input 
                        id="brand-price" 
                        type="number"
                        value={formData.inspection_price} 
                        onChange={e => setFormData({...formData, inspection_price: parseInt(e.target.value)})}
                        placeholder="350000"
                        required 
                    />
                </div>
                <DialogFooter className="pt-4">
                    <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Batal</Button>
                    <Button type="submit" className="bg-blue-600" disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {editingBrand ? 'Simpan Perubahan' : 'Tambah Merk'}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
