import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { RupiahInput } from "@/components/shared/RupiahInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowLeft, Edit2, Loader2, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { formatTanggal } from "@/lib/utils";
import { toast } from "sonner";

// Master Harga (Manajemen Kendaraan → Master Harga): kisaran harga pasar per
// model dan rentang tahun sebagai acuan penilaian kesesuaian harga pada laporan,
// beserta faktor penyesuaian berdasarkan hasil inspeksi.

const rupiah = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);

const KOSONG = { id: 0, brand_id: "", car_model_id: "", year_from: "", year_to: "", price_min: 0, price_max: 0, determinants: "", source: "" };

type Faktor = {
    nilai: { A: number; B: number; C: number; D: number };
    kmWajarMobil: number; kmWajarMotor: number; potongPer10rbKm: number; maksPotongKm: number; pajakMati: number;
};

export default function AdminMasterHarga() {
    const [daftar, setDaftar] = useState<any[]>([]);
    const [memuat, setMemuat] = useState(true);
    const [cari, setCari] = useState("");
    const [jenis, setJenis] = useState<"semua" | "mobil" | "motor">("semua");
    const [brands, setBrands] = useState<any[]>([]);
    const [models, setModels] = useState<any[]>([]);
    const [form, setForm] = useState<typeof KOSONG | null>(null);
    const [menyimpan, setMenyimpan] = useState(false);
    const [faktor, setFaktor] = useState<Faktor | null>(null);
    const [simpanFaktor, setSimpanFaktor] = useState(false);

    const muat = async () => {
        setMemuat(true);
        try {
            const [h, b, f] = await Promise.all([
                api.get("/master/harga"), api.get("/master/brands"), api.get("/master/harga-faktor"),
            ]);
            setDaftar(h.data || []);
            setBrands(b.data || []);
            setFaktor(f.data);
        } catch {
            toast.error("Gagal memuat master harga.");
        } finally {
            setMemuat(false);
        }
    };
    useEffect(() => { muat(); }, []);

    // Model mengikuti merek yang dipilih pada form
    useEffect(() => {
        if (!form?.brand_id) { setModels([]); return; }
        api.get(`/master/brands/${form.brand_id}/models`).then((r) => setModels(r.data || [])).catch(() => setModels([]));
    }, [form?.brand_id]);

    const tampil = useMemo(() => {
        const q = cari.trim().toLowerCase();
        return daftar.filter((d) =>
            (jenis === "semua" || d.vehicle_type === jenis) &&
            (!q || `${d.brand_name} ${d.model_name}`.toLowerCase().includes(q)));
    }, [daftar, cari, jenis]);

    const ubah = (k: keyof typeof KOSONG, v: any) => setForm((f) => (f ? { ...f, [k]: v } : f));

    const simpan = async (e: FormEvent) => {
        e.preventDefault();
        if (!form) return;
        setMenyimpan(true);
        const isi = {
            car_model_id: Number(form.car_model_id), year_from: Number(form.year_from), year_to: Number(form.year_to),
            price_min: form.price_min, price_max: form.price_max, determinants: form.determinants, source: form.source,
        };
        try {
            if (form.id) await api.put(`/master/harga/${form.id}`, isi);
            else await api.post("/master/harga", isi);
            toast.success("Master harga disimpan.");
            setForm(null);
            muat();
        } catch (err: any) {
            toast.error(err.response?.data?.message || "Gagal menyimpan master harga.");
        } finally {
            setMenyimpan(false);
        }
    };

    const hapus = async (d: any) => {
        const ok = await confirmDialog({
            title: "Hapus Master Harga",
            description: `Hapus kisaran harga ${d.brand_name} ${d.model_name} tahun ${d.year_from}–${d.year_to}? Laporan yang sudah terbit tidak berubah.`,
            confirmText: "Hapus", destructive: true,
        });
        if (!ok) return;
        try {
            await api.delete(`/master/harga/${d.id}`);
            toast.success("Master harga dihapus.");
            muat();
        } catch {
            toast.error("Gagal menghapus master harga.");
        }
    };

    const ubahFaktor = (k: string, v: string) => {
        if (!faktor) return;
        const n = Number(v.replace(/[^\d.]/g, "")) || 0;
        if (k.startsWith("nilai.")) setFaktor({ ...faktor, nilai: { ...faktor.nilai, [k.slice(6)]: n } });
        else setFaktor({ ...faktor, [k]: n } as Faktor);
    };
    const kirimFaktor = async () => {
        if (!faktor) return;
        setSimpanFaktor(true);
        try {
            await api.put("/master/harga-faktor", faktor);
            toast.success("Faktor penyesuaian disimpan.");
        } catch (err: any) {
            toast.error(err.response?.data?.message || "Gagal menyimpan faktor penyesuaian.");
        } finally {
            setSimpanFaktor(false);
        }
    };

    const brandTerpilih = brands.find((b) => String(b.id) === String(form?.brand_id));

    return (
        <AdminLayout>
            <PageHeader
                title="Master Harga"
                subtitle="Kisaran harga pasar kendaraan bekas sebagai acuan penilaian kesesuaian harga pada laporan inspeksi"
                actions={
                    <div className="flex gap-2">
                        <Link to="/admin/cars">
                            <Button variant="outline"><ArrowLeft size={18} className="mr-2" /> Kembali</Button>
                        </Link>
                        <Button onClick={() => setForm({ ...KOSONG })}><Plus size={18} className="mr-2" /> Tambah Harga</Button>
                    </div>
                }
            />

            <div className="flex flex-col sm:flex-row gap-3 mb-4">
                <div className="flex rounded-xl border bg-white overflow-hidden w-fit">
                    {(["semua", "mobil", "motor"] as const).map((j) => (
                        <button key={j} type="button" onClick={() => setJenis(j)}
                            className={`px-4 py-2 text-sm font-semibold capitalize ${jenis === j ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>
                            {j}
                        </button>
                    ))}
                </div>
                <div className="relative max-w-xs w-full">
                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <Input placeholder="Cari merek atau model..." className="pl-10 bg-white" value={cari} onChange={(e) => setCari(e.target.value)} />
                </div>
            </div>

            {memuat ? <Loader2 className="animate-spin mx-auto my-20" /> : (
                <div className="bg-white rounded-xl border overflow-x-auto mb-8">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50">
                                <TableHead className="font-bold">Merek & Model</TableHead>
                                <TableHead className="font-bold">Tahun</TableHead>
                                <TableHead className="font-bold">Kisaran Harga Pasar</TableHead>
                                <TableHead className="font-bold">Penentu Harga</TableHead>
                                <TableHead className="font-bold">Sumber</TableHead>
                                <TableHead className="font-bold">Diperbarui</TableHead>
                                <TableHead className="text-right font-bold">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {tampil.map((d) => (
                                <TableRow key={d.id}>
                                    <TableCell className="font-bold text-slate-900 whitespace-nowrap">
                                        {d.brand_name} {d.model_name}
                                        <span className="ml-2 text-[10px] font-bold uppercase text-slate-400">{d.vehicle_type}</span>
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap">{d.year_from === d.year_to ? d.year_from : `${d.year_from}–${d.year_to}`}</TableCell>
                                    <TableCell className="whitespace-nowrap font-semibold">{rupiah(d.price_min)} – {rupiah(d.price_max)}</TableCell>
                                    <TableCell className="max-w-[260px] text-xs text-slate-500 whitespace-normal">{d.determinants || "-"}</TableCell>
                                    <TableCell className="text-xs text-slate-500 whitespace-normal">{d.source || "-"}</TableCell>
                                    <TableCell className="text-xs whitespace-nowrap">{formatTanggal(d.updated_at)}</TableCell>
                                    <TableCell className="text-right whitespace-nowrap">
                                        <Button variant="ghost" size="icon" className="h-8 w-8" title="Ubah"
                                            onClick={() => setForm({
                                                id: d.id, brand_id: String(d.brand_id), car_model_id: String(d.car_model_id),
                                                year_from: String(d.year_from), year_to: String(d.year_to),
                                                price_min: Number(d.price_min), price_max: Number(d.price_max),
                                                determinants: d.determinants || "", source: d.source || "",
                                            })}>
                                            <Edit2 size={14} />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500" title="Hapus" onClick={() => hapus(d)}>
                                            <Trash2 size={14} />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                            {tampil.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center py-10 text-slate-400">Belum ada master harga.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            )}

            {faktor && (
                <div className="bg-white rounded-xl border p-6 space-y-5">
                    <div>
                        <h3 className="font-bold text-slate-900 flex items-center gap-2"><SlidersHorizontal size={18} className="text-blue-600" /> Faktor Penyesuaian</h3>
                        <p className="text-sm text-slate-500">
                            Kisaran harga pasar dikurangi sesuai hasil inspeksi. Estimasi biaya perbaikan dari inspektor dikurangkan langsung dalam rupiah.
                        </p>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        {(["A", "B", "C", "D"] as const).map((n) => (
                            <div key={n} className="space-y-1.5">
                                <Label>Potongan nilai {n} (%)</Label>
                                <Input inputMode="decimal" value={faktor.nilai[n]} onChange={(e) => ubahFaktor(`nilai.${n}`, e.target.value)} />
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                        <div className="space-y-1.5"><Label>Km wajar/tahun mobil</Label>
                            <Input inputMode="numeric" value={faktor.kmWajarMobil} onChange={(e) => ubahFaktor("kmWajarMobil", e.target.value)} /></div>
                        <div className="space-y-1.5"><Label>Km wajar/tahun motor</Label>
                            <Input inputMode="numeric" value={faktor.kmWajarMotor} onChange={(e) => ubahFaktor("kmWajarMotor", e.target.value)} /></div>
                        <div className="space-y-1.5"><Label>Potongan per 10.000 km lebih (%)</Label>
                            <Input inputMode="decimal" value={faktor.potongPer10rbKm} onChange={(e) => ubahFaktor("potongPer10rbKm", e.target.value)} /></div>
                        <div className="space-y-1.5"><Label>Batas potongan km (%)</Label>
                            <Input inputMode="decimal" value={faktor.maksPotongKm} onChange={(e) => ubahFaktor("maksPotongKm", e.target.value)} /></div>
                        <div className="space-y-1.5"><Label>Potongan pajak mati (%)</Label>
                            <Input inputMode="decimal" value={faktor.pajakMati} onChange={(e) => ubahFaktor("pajakMati", e.target.value)} /></div>
                    </div>
                    <Button onClick={kirimFaktor} disabled={simpanFaktor}>
                        {simpanFaktor && <Loader2 size={16} className="mr-2 animate-spin" />} Simpan Faktor
                    </Button>
                </div>
            )}

            <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
                <DialogContent className="max-w-lg">
                    <DialogHeader><DialogTitle>{form?.id ? "Ubah Master Harga" : "Tambah Master Harga"}</DialogTitle></DialogHeader>
                    {form && (
                        <form onSubmit={simpan} className="space-y-4 py-2">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label>Merek</Label>
                                    <select required value={form.brand_id}
                                        onChange={(e) => setForm({ ...form, brand_id: e.target.value, car_model_id: "" })}
                                        className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm bg-white">
                                        <option value="">Pilih merek</option>
                                        {brands.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.vehicle_type})</option>)}
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Model</Label>
                                    <select required value={form.car_model_id} disabled={!form.brand_id}
                                        onChange={(e) => ubah("car_model_id", e.target.value)}
                                        className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm bg-white disabled:bg-slate-50">
                                        <option value="">Pilih model</option>
                                        {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Tahun dari</Label>
                                    <Input required inputMode="numeric" maxLength={4} placeholder="2018" value={form.year_from}
                                        onChange={(e) => ubah("year_from", e.target.value.replace(/\D/g, ""))} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Tahun sampai</Label>
                                    <Input required inputMode="numeric" maxLength={4} placeholder="2019" value={form.year_to}
                                        onChange={(e) => ubah("year_to", e.target.value.replace(/\D/g, ""))} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Harga bawah</Label>
                                    <RupiahInput value={form.price_min} onValueChange={(v) => ubah("price_min", v)} placeholder="Rp 120.000.000" />
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Harga atas</Label>
                                    <RupiahInput value={form.price_max} onValueChange={(v) => ubah("price_max", v)} placeholder="Rp 140.000.000" />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <Label>Keterangan penentu harga</Label>
                                <Textarea rows={3} value={form.determinants} onChange={(e) => ubah("determinants", e.target.value)}
                                    placeholder="Mis. irit bahan bakar, suku cadang mudah didapat, nilai jual kembali stabil" />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Sumber data pasar</Label>
                                <Input value={form.source} onChange={(e) => ubah("source", e.target.value)}
                                    placeholder="Mis. rata-rata iklan OLX dan Mobil123, November 2026" />
                            </div>
                            {brandTerpilih && (
                                <p className="text-[11px] text-slate-400">
                                    Kisaran ini dipakai untuk {brandTerpilih.vehicle_type} {brandTerpilih.name} sesuai model dan tahun produksinya.
                                </p>
                            )}
                            <DialogFooter>
                                <Button type="submit" disabled={menyimpan}>
                                    {menyimpan && <Loader2 size={16} className="mr-2 animate-spin" />} Simpan
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>
        </AdminLayout>
    );
}
