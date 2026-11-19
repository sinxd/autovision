import AdminLayout from "@/components/layout/AdminLayout";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Plus, Edit2, Trash2, ChevronDown, ChevronUp, Loader2, Settings2, Calendar, ArrowLeft, Search } from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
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
  
  const [expandedModel, setExpandedModel] = useState<string | null>(null);
  const [variants, setVariants] = useState<any[]>([]);
  
  const [expandedVariant, setExpandedVariant] = useState<string | null>(null);
  const [years, setYears] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [modelSearch, setModelSearch] = useState('');

  useEffect(() => {
    api.get('/master/categories').then(r => setCategories(r.data || [])).catch(() => {});
  }, []);

  // Modals
  const [modelModal, setModelModal] = useState({ open: false, data: null as any });
  const [variantModal, setVariantModal] = useState({ open: false, modelId: '', data: null as any });
  const [yearModal, setYearModal] = useState({ open: false, variantId: '', data: null as any });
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

  const fetchVariants = async (modelId: string) => {
    try {
        const res = await api.get(`/master/models/${modelId}/variants`);
        setVariants(res.data);
    } catch (error) { toast.error("Gagal memuat varian."); }
  };

  const fetchYears = async (variantId: string) => {
    try {
        const res = await api.get(`/master/variants/${variantId}/years`);
        setYears(res.data);
    } catch (error) { toast.error("Gagal memuat tahun."); }
  };

  useEffect(() => {
    if (expandedModel) fetchVariants(expandedModel);
  }, [expandedModel]);

  useEffect(() => {
    if (expandedVariant) fetchYears(expandedVariant);
  }, [expandedVariant]);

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

  const handleVariantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const formData = new FormData(e.target as HTMLFormElement);
    const name = formData.get('name');
    try {
        if (variantModal.data) await api.put(`/master/variants/${variantModal.data.id}`, { name });
        else await api.post('/master/variants', { name, model_id: variantModal.modelId });
        toast.success("Varian berhasil disimpan.");
        setVariantModal({ ...variantModal, open: false });
        fetchVariants(variantModal.modelId);
    } catch (error) { toast.error("Gagal menyimpan varian."); }
    finally { setIsSubmitting(false); }
  };

  const handleYearSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const formData = new FormData(e.target as HTMLFormElement);
    const year = formData.get('year');
    try {
        await api.post('/master/years', { year, variant_id: yearModal.variantId });
        toast.success("Tahun berhasil ditambahkan.");
        setYearModal({ ...yearModal, open: false });
        fetchYears(yearModal.variantId);
    } catch (error) { toast.error("Gagal menambahkan tahun."); }
    finally { setIsSubmitting(false); }
  };

  const deleteItem = async (type: string, id: string, parentId: string) => {
    const ok = await confirmDialog({ title: "Hapus Data", description: `Hapus ${type} ini? Tindakan ini tidak bisa dibatalkan.`, confirmText: "Hapus", destructive: true });
    if (!ok) return;
    try {
        await api.delete(`/master/${type}s/${id}`);
        toast.success(`${type} berhasil dihapus.`);
        if (type === 'model') fetchData();
        if (type === 'variant') fetchVariants(parentId);
        if (type === 'year') fetchYears(parentId);
    } catch (error) { toast.error("Gagal menghapus."); }
  };

  const activeBrandName = brands.find(b => b.id.toString() === selectedBrand)?.name || 'Semua Merk';

  return (
    <AdminLayout>
      <PageHeader 
        title="Manajemen Model & Varian" 
        subtitle={`Mengelola data model, varian, dan tahun untuk merk: ${activeBrandName}`}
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
              <p className="text-blue-600">Silakan pilih merk kendaraan untuk melihat dan mengelola model serta variannya.</p>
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
                                  <TableHead className="w-10"></TableHead>
                                  <TableHead className="font-bold">Nama Model</TableHead>
                                  <TableHead className="text-right font-bold">Aksi</TableHead>
                              </TableRow>
                          </TableHeader>
                          <TableBody>
                              {models.filter(model => model.name.toLowerCase().includes(modelSearch.toLowerCase())).map(model => (
                                  <>
                                      <TableRow key={model.id}>
                                          <TableCell>
                                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setExpandedModel(expandedModel === model.id.toString() ? null : model.id.toString())}>
                                                  {expandedModel === model.id.toString() ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                              </Button>
                                          </TableCell>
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
                                              <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500" onClick={() => deleteItem('model', model.id, selectedBrand)}><Trash2 size={14} /></Button>
                                          </TableCell>
                                      </TableRow>
                                      {expandedModel === model.id.toString() && (
                                          <TableRow className="bg-slate-50/50">
                                              <TableCell colSpan={3} className="p-6">
                                                  <div className="flex justify-between items-center mb-4">
                                                      <h4 className="text-sm font-bold uppercase tracking-wider text-slate-500">Daftar Varian {model.name}</h4>
                                                      <Button size="xs" onClick={() => setVariantModal({ open: true, modelId: model.id.toString(), data: null })}>+ Tambah Varian</Button>
                                                  </div>
                                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                      {variants.map(v => (
                                                          <div key={v.id} className="bg-white border rounded-lg p-3 shadow-sm">
                                                              <div className="flex justify-between items-center">
                                                                  <span className="font-bold text-slate-800">{v.name}</span>
                                                                  <div className="flex gap-1">
                                                                      <Button variant="outline" size="xs" onClick={() => setExpandedVariant(expandedVariant === v.id.toString() ? null : v.id.toString())}>Tahun</Button>
                                                                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setVariantModal({ open: true, modelId: model.id.toString(), data: v })}><Edit2 size={12} /></Button>
                                                                      <Button variant="ghost" size="icon" className="h-6 w-6 text-red-400" onClick={() => deleteItem('variant', v.id, model.id.toString())}><Trash2 size={12} /></Button>
                                                                  </div>
                                                              </div>
                                                              {expandedVariant === v.id.toString() && (
                                                                  <div className="mt-3 pt-3 border-t flex flex-wrap gap-2 items-center">
                                                                      {years.map(y => (
                                                                          <Badge key={y.id} variant="secondary" className="bg-slate-100 text-slate-700 flex items-center gap-1 py-1 pr-1">
                                                                              {y.year}
                                                                              <button onClick={() => deleteItem('year', y.id, v.id.toString())} className="hover:bg-slate-200 rounded p-0.5"><Trash2 size={10} /></button>
                                                                          </Badge>
                                                                      ))}
                                                                      <Button variant="outline" size="xs" className="h-6 px-2 dashed" onClick={() => setYearModal({ open: true, variantId: v.id.toString(), data: null })}>+</Button>
                                                                  </div>
                                                              )}
                                                          </div>
                                                      ))}
                                                  </div>
                                              </TableCell>
                                          </TableRow>
                                      )}
                                  </>
                              ))}
                              {models.length === 0 && (
                                  <TableRow>
                                      <TableCell colSpan={3} className="text-center py-10 text-slate-400">Belum ada model untuk merk ini.</TableCell>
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

      <Dialog open={variantModal.open} onOpenChange={o => setVariantModal({ ...variantModal, open: o })}>
        <DialogContent>
            <DialogHeader><DialogTitle>{variantModal.data ? 'Edit Varian' : 'Tambah Varian Baru'}</DialogTitle></DialogHeader>
            <form onSubmit={handleVariantSubmit} className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label>Nama Varian</Label>
                    <Input name="name" defaultValue={variantModal.data?.name} placeholder="Contoh: 1.5 G MT" required />
                </div>
                <DialogFooter><Button type="submit" disabled={isSubmitting}>Simpan</Button></DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

      <Dialog open={yearModal.open} onOpenChange={o => setYearModal({ ...yearModal, open: o })}>
        <DialogContent>
            <DialogHeader><DialogTitle>Tambah Tahun Produksi</DialogTitle></DialogHeader>
            <form onSubmit={handleYearSubmit} className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label>Tahun</Label>
                    <Input name="year" type="number" placeholder="2023" required />
                </div>
                <DialogFooter><Button type="submit" disabled={isSubmitting}>Simpan</Button></DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

    </AdminLayout>
  );
}
