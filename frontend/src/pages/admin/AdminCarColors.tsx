import AdminLayout from "@/components/layout/AdminLayout";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Palette, Loader2, ArrowLeft } from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { 
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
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

export default function AdminCarColors() {
  const { brandId } = useParams();
  const [brands, setBrands] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<string>(brandId || 'all');
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [colorModal, setColorModal] = useState({ open: false, data: null as any });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const brandsRes = await api.get('/master/brands');
      setBrands(brandsRes.data);
      if (selectedBrand !== 'all') {
          const res = await api.get(`/master/brands/${selectedBrand}/colors`);
          setColors(res.data);
      } else {
          setColors([]);
      }
    } catch (error) {
      toast.error("Gagal memuat data warna.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (brandId) setSelectedBrand(brandId);
  }, [brandId]);

  useEffect(() => {
    fetchData();
  }, [selectedBrand]);

  const handleColorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedBrand === 'all') return toast.warning("Pilih merk terlebih dahulu.");
    setIsSubmitting(true);
    const formData = new FormData(e.target as HTMLFormElement);
    const color_name = formData.get('color_name');
    try {
        await api.post('/master/colors', { color_name, brand_id: selectedBrand });
        toast.success("Warna berhasil ditambahkan.");
        setColorModal({ open: false, data: null });
        fetchData();
    } catch (error) { toast.error("Gagal menambahkan warna."); }
    finally { setIsSubmitting(false); }
  };

  const deleteColor = async (id: string) => {
    const ok = await confirmDialog({ title: "Hapus Warna", description: "Hapus pilihan warna ini?", confirmText: "Hapus", destructive: true });
    if (!ok) return;
    try {
        await api.delete(`/master/colors/${id}`);
        toast.success("Warna berhasil dihapus.");
        fetchData();
    } catch (error) { toast.error("Gagal menghapus warna."); }
  };

  const activeBrandName = brands.find(b => b.id.toString() === selectedBrand)?.name || 'Semua Merk';

  return (
    <AdminLayout>
      <PageHeader 
        title="Manajemen Warna Kendaraan" 
        subtitle={`Mengelola pilihan warna untuk merk: ${activeBrandName}`}
        actions={
            <div className="flex gap-2">
                <Link to="/admin/cars">
                    <Button variant="outline"><ArrowLeft size={18} className="mr-2" /> Kembali</Button>
                </Link>
                <Button disabled={selectedBrand === 'all'} onClick={() => setColorModal({ open: true, data: null })}>
                    <Plus size={18} className="mr-2" /> Tambah Warna
                </Button>
            </div>
        }
      />

      <div className="bg-white p-6 rounded-xl border mb-6 flex items-center gap-4 shadow-sm">
        <div className="w-64">
            <Label className="mb-2 block text-slate-500 font-medium">Filter Berdasarkan Merk</Label>
            {brands.length > 0 && (
              <Select value={selectedBrand} onValueChange={setSelectedBrand}>
                <SelectTrigger className="rounded-lg">
                    <SelectValue placeholder="Pilih Merk">
                        {brands.find(b => b.id.toString() === selectedBrand)?.name}
                    </SelectValue>
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Pilih Merk Kendaraan...</SelectItem>
                    {brands.map(b => (
                        <SelectItem key={b.id} value={b.id.toString()}>
                            {b.name}
                        </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
            {brands.length === 0 && <div className="h-10 w-full bg-slate-100 animate-pulse rounded-lg"></div>}
        </div>
      </div>

      {selectedBrand === 'all' ? (
          <div className="bg-slate-100/50 border border-slate-200 border-dashed p-20 rounded-2xl text-center">
              <Palette size={48} className="mx-auto text-slate-300 mb-4" />
              <h3 className="text-lg font-bold text-slate-400">Pilih Merk Kendaraan</h3>
              <p className="text-slate-400">Pilihan warna dikelola berdasarkan merk kendaraan tertentu.</p>
          </div>
      ) : (
          <div className="space-y-6">
              {isLoading ? <Loader2 className="animate-spin mx-auto py-20 text-blue-600" /> : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {colors.map(color => (
                          <div key={color.id} className="bg-white p-4 rounded-xl border shadow-sm flex items-center justify-between hover:shadow-md transition-shadow group">
                              <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-full border shadow-inner flex items-center justify-center bg-slate-50">
                                      <Palette size={18} className="text-slate-400" />
                                  </div>
                                  <span className="font-bold text-slate-900">{color.color_name}</span>
                              </div>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100" 
                                onClick={() => deleteColor(color.id)}
                              >
                                  <Trash2 size={16} />
                              </Button>
                          </div>
                      ))}
                      {colors.length === 0 && (
                          <div className="col-span-full py-10 text-center text-slate-400 font-medium">
                              Belum ada pilihan warna untuk merk ini.
                          </div>
                      )}
                  </div>
              )}
          </div>
      )}

      {/* Modal */}
      <Dialog open={colorModal.open} onOpenChange={o => setColorModal({ ...colorModal, open: o })}>
        <DialogContent>
            <DialogHeader><DialogTitle>Tambah Pilihan Warna</DialogTitle></DialogHeader>
            <form onSubmit={handleColorSubmit} className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label>Nama Warna</Label>
                    <Input name="color_name" placeholder="Contoh: Hitam Metalik" required />
                </div>
                <DialogFooter><Button type="submit" disabled={isSubmitting}>Simpan Warna</Button></DialogFooter>
            </form>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
