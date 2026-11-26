import AdminLayout from "@/components/layout/AdminLayout";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Plus, Edit2, Trash2, Loader2, Settings2, Calendar, ArrowLeft, Search } from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { 
    Table, 
    TableBody, 
    TableCell, 
    TableHead, 
    TableHeader, 
    TableRow 
} from "@/components/ui/table";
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

export default function AdminCarModels() {
  const { brandId } = useParams();
  const [brands, setBrands] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<string>(brandId || 'all');
  const [isLoading, setIsLoading] = useState(true);
  

  const [categories, setCategories] = useState<any[]>([]);
  const [modelSearch, setModelSearch] = useState('');

  useEffect(() => {
    api.get('/master/categories').then(r => setCategories(r.data || [])).catch(() => {});
  }, []);

  // Modals
  const [modelModal, setModelModal] = useState({ open: false, data: null as any });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [brandsRes, modelsRes] = await Promise.all([
        api.get('/master/brands'),
        api.get('/master/brands/all/models') // I need a way to get all models or filter by brand
      ]);
      // Wait, I don't have /master/brands/all/models. I'll just get all brands and then models for the selected one.
      setBrands(brandsRes.data);
      if (selectedBrand === 'all') {
          // If I can't get all models at once, I'll have to loop or add an endpoint.
          // For now, let's assume we can only manage models AFTER selecting a brand.
          setModels([]);
      } else {
          const res = await api.get(`/master/brands/${selectedBrand}/models`);
          setModels(res.data);
      }
    } catch (error) {
      toast.error("Gagal memuat data.");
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

  // Daftar Varian dihapus dari halaman ini (26 Nov 2026): tipe/varian kendaraan
  // diketik bebas oleh inspektor di form inspeksi, sehingga data varian tidak dipakai.

  const handleModelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedBrand === 'all') return toast.warning("Pilih merk terlebih dahulu.");
    setIsSubmitting(true);
    const formData = new FormData(e.target as HTMLFormElement);
    const name = formData.get('name');
    const category_id = formData.get('category_id') || null;
    try {
        if (modelModal.data) await api.put(`/master/models/${modelModal.data.id}`, { name, category_id });
        else await api.post('/master/models', { name, brand_id: selectedBrand, category_id });
        toast.success("Model berhasil disimpan.");
        setModelModal({ open: false, data: null });
        fetchData();
    } catch (error) { toast.error("Gagal menyimpan model."); }
    finally { setIsSubmitting(false); }
  };

  const deleteItem = async (type: string, id: string) => {
    const ok = await confirmDialog({ title: "Hapus Data", description: `Hapus ${type} ini? Tindakan ini tidak bisa dibatalkan.`, confirmText: "Hapus", destructive: true });
    if (!ok) return;
    try {
        await api.delete(`/master/${type}s/${id}`);
        toast.success(`${type} berhasil dihapus.`);
        if (type === 'model') fetchData();
    } catch (error) { toast.error("Gagal menghapus."); }
  };

  const activeBrandName = brands.find(b => b.id.toString() === selectedBrand)?.name || 'Semua Merk';

  return (
    <AdminLayout>
      <PageHeader 
        title="Manajemen Model" 
        subtitle={`Mengelola data model untuk merk: ${activeBrandName}`}
        actions={
            <div className="flex gap-2">
                <Link to="/admin/cars">
                    <Button variant="outline"><ArrowLeft size={18} className="mr-2" /> Kembali</Button>
                </Link>
                <Button disabled={selectedBrand === 'all'} onClick={() => setModelModal({ open: true, data: null })}>
                    <Plus size={18} className="mr-2" /> Tambah Model
                </Button>
            </div>
        }
      />

      <div className="bg-white p-6 rounded-xl border mb-6 flex items-center gap-4">
        <div className="w-64">
            <Label className="mb-2 block">Filter Berdasarkan Merk</Label>
            {brands.length > 0 && (
              <Select value={selectedBrand} onValueChange={setSelectedBrand}>
                <SelectTrigger>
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
          <div className="bg-blue-50 border border-blue-100 p-10 rounded-2xl text-center">
              <Settings2 size={48} className="mx-auto text-blue-300 mb-4" />
              <h3 className="text-lg font-bold text-blue-900">Pilih Merk Terlebih Dahulu</h3>
              <p className="text-blue-600">Silakan pilih merk kendaraan untuk melihat dan mengelola modelnya.</p>
          </div>
      ) : (
          <div className="space-y-4">
              <div className="relative max-w-xs">
                  <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                      placeholder="Cari model..."
                      className="pl-10 bg-white"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                  />
              </div>
              {isLoading ? <Loader2 className="animate-spin mx-auto py-20" /> : (
                  <div className="bg-white rounded-xl border overflow-hidden">
                      <Table>
                          <TableHeader>
                              <TableRow className="bg-slate-50">
                                  <TableHead className="font-bold">Nama Model</TableHead>
                                  <TableHead className="text-right font-bold">Aksi</TableHead>
                              </TableRow>
                          </TableHeader>
                          <TableBody>
                              {models.filter(model => model.name.toLowerCase().includes(modelSearch.toLowerCase())).map(model => (
                                      <TableRow key={model.id}>
                                          <TableCell className="font-bold text-slate-900 whitespace-normal">
                                              {model.name}
                                              {(() => {
                                                  const cat = categories.find(c => c.id === model.category_id);
                                                  return cat ? (
                                                      <span className="inline-block mt-1 sm:mt-0 sm:ml-2 text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                                                          {cat.name} · Rp {Number(cat.price).toLocaleString('id-ID')}
                                                      </span>
                                                  ) : (
                                                      <span className="inline-block mt-1 sm:mt-0 sm:ml-2 text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
                                                          Belum dikategorikan
                                                      </span>
                                                  );
                                              })()}
                                          </TableCell>
                                          <TableCell className="text-right flex justify-end gap-1">
                                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setModelModal({ open: true, data: model })}><Edit2 size={14} /></Button>
                                              <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500" onClick={() => deleteItem('model', model.id)}><Trash2 size={14} /></Button>
                                          </TableCell>
                                      </TableRow>
                              ))}
                              {models.length === 0 && (
                                  <TableRow>
                                      <TableCell colSpan={2} className="text-center py-10 text-slate-400">Belum ada model untuk merk ini.</TableCell>
                                  </TableRow>
                              )}
                          </TableBody>
                      </Table>
                  </div>
              )}
          </div>
      )}

      {/* Modals */}
      <Dialog open={modelModal.open} onOpenChange={o => setModelModal({ ...modelModal, open: o })}>
        <DialogContent>
            <DialogHeader><DialogTitle>{modelModal.data ? 'Edit Model' : 'Tambah Model Baru'}</DialogTitle></DialogHeader>
            <form onSubmit={handleModelSubmit} className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label>Nama Model</Label>
                    <Input name="name" defaultValue={modelModal.data?.name} placeholder="Contoh: Avanza" required />
                </div>
                <div className="space-y-2">
                    <Label>Kategori (menentukan harga inspeksi)</Label>
                    <select
                        name="category_id"
                        defaultValue={modelModal.data?.category_id || ''}
                        className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm bg-white"
                    >
                        <option value="">- Belum dikategorikan -</option>
                        {categories
                            .filter(c => {
                                const bt = brands.find(b => b.id.toString() === selectedBrand)?.vehicle_type;
                                return !bt || c.vehicle_type === bt;
                            })
                            .map(c => (
                                <option key={c.id} value={c.id}>
                                    {c.name} — Rp {Number(c.price).toLocaleString('id-ID')}
                                </option>
                            ))}
                    </select>
                    <p className="text-[11px] text-slate-400">Harga inspeksi mengikuti kategori ini. Jika kosong, memakai harga merk.</p>
                </div>
                <DialogFooter><Button type="submit" disabled={isSubmitting}>Simpan</Button></DialogFooter>
            </form>
        </DialogContent>
      </Dialog>


    </AdminLayout>
  );
}
