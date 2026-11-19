import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from "@/components/ui/dialog";
import { Loader2, Check, X, Wallet, Save, Copy, Banknote, Upload, AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import api, { getFileUrl } from "@/lib/api";
import { toast } from "sonner";
import { formatTanggal } from "@/lib/utils";

const rupiah = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

export default function AdminClaims() {
  const [claims, setClaims] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  // Dialog "Setujui & Transfer" (bukti wajib) dan dialog tolak (alasan wajib).
  const [bayarTarget, setBayarTarget] = useState<any>(null);
  const [bukti, setBukti] = useState<File | null>(null);
  const [catatan, setCatatan] = useState("");
  const [tolakTarget, setTolakTarget] = useState<any>(null);
  const [alasan, setAlasan] = useState("");
  const [fees, setFees] = useState<{ fee_percent_mobil: string; fee_percent_motor: string }>({ fee_percent_mobil: "", fee_percent_motor: "" });
  const [preview, setPreview] = useState<any[]>([]);
  const [savingFee, setSavingFee] = useState(false);

  const load = async () => {
    try {
      const [c, f] = await Promise.all([
        api.get(`/admin/claims?status=${filter}`),
        api.get(`/admin/fees`),
      ]);
      setClaims(c.data);
      setFees({ fee_percent_mobil: String(f.data.fee_percent_mobil), fee_percent_motor: String(f.data.fee_percent_motor) });
      setPreview(f.data.preview || []);
    } catch (e) { console.error(e); }
    finally { setIsLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [filter]);

  const salin = (teks: string) => {
    navigator.clipboard?.writeText(teks);
    toast.success("Nomor rekening disalin.");
  };

  // Setujui = admin sudah mentransfer dana; bukti transfer dikirim sebagai multipart.
  const bayar = async () => {
    if (!bayarTarget) return;
    if (!bukti) { toast.warning("Unggah bukti transfer terlebih dahulu."); return; }
    setBusyId(bayarTarget.id);
    try {
      const fd = new FormData();
      fd.append("action", "approve");
      if (catatan.trim()) fd.append("admin_note", catatan.trim());
      fd.append("proof", bukti);
      await api.put(`/admin/claims/${bayarTarget.id}`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Pencairan ditandai sudah ditransfer. Inspektor sudah diberi tahu.");
      setBayarTarget(null); setBukti(null); setCatatan("");
      await load();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal memproses klaim.");
    } finally { setBusyId(null); }
  };

  const tolak = async () => {
    if (!tolakTarget) return;
    if (!alasan.trim()) { toast.warning("Isi alasan penolakan."); return; }
    setBusyId(tolakTarget.id);
    try {
      await api.put(`/admin/claims/${tolakTarget.id}`, { action: "reject", admin_note: alasan.trim() });
      toast.success("Klaim ditolak. Inspektor sudah diberi tahu.");
      setTolakTarget(null); setAlasan("");
      await load();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal memproses klaim.");
    } finally { setBusyId(null); }
  };

  const saveFees = async () => {
    setSavingFee(true);
    try {
      const res = await api.put(`/admin/fees`, {
        fee_percent_mobil: Number(fees.fee_percent_mobil),
        fee_percent_motor: Number(fees.fee_percent_motor),
      });
      setPreview(res.data.preview || []);
      toast.success("Bagi hasil diperbarui. Berlaku untuk inspeksi yang diselesaikan setelah ini.");
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal menyimpan fee.");
    } finally { setSavingFee(false); }
  };

  return (
    <AdminLayout>
      <PageHeader title="Klaim & Fee Inspektor" subtitle="Transfer pencairan saldo inspektor beserta buktinya, dan atur fee per inspeksi." />

      {/* Pengaturan fee */}
      <Card className="border-none shadow-sm rounded-3xl mb-8">
        <CardContent className="p-6">
          <div className="flex items-center gap-2 text-slate-800 font-black mb-1"><Wallet size={18} /> Bagi Hasil Inspektor</div>
          <p className="text-xs text-slate-500 mb-4 leading-relaxed">
            Porsi inspektor dihitung sebagai persentase dari harga paket, sehingga adil untuk
            paket murah maupun mahal. Sisanya menjadi pendapatan platform.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Porsi Inspektor — Mobil (%)</label>
              <Input
                type="number" min={0} max={100}
                value={fees.fee_percent_mobil}
                onChange={(e) => setFees({ ...fees, fee_percent_mobil: e.target.value })}
                className="py-6 rounded-xl font-bold"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Porsi Inspektor — Motor (%)</label>
              <Input
                type="number" min={0} max={100}
                value={fees.fee_percent_motor}
                onChange={(e) => setFees({ ...fees, fee_percent_motor: e.target.value })}
                className="py-6 rounded-xl font-bold"
              />
            </div>
            <Button onClick={saveFees} disabled={savingFee} className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl font-bold py-6 gap-2">
              {savingFee ? <Loader2 size={18} className="animate-spin" /> : <><Save size={18} /> Simpan</>}
            </Button>
          </div>

          {/* Simulasi per paket: admin bisa langsung melihat dampak persentase */}
          {preview.length > 0 && (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b">
                    <th className="py-2 pr-2 sm:pr-4">Paket</th>
                    <th className="py-2 pr-2 sm:pr-4 text-right">Harga</th>
                    <th className="py-2 pr-2 sm:pr-4 text-right">Inspektor</th>
                    <th className="py-2 text-right">Platform</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((p, i) => (
                    <tr key={i} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-2 sm:pr-4 font-bold text-slate-700">{p.name}</td>
                      <td className="py-2 pr-2 sm:pr-4 text-right text-slate-500 whitespace-nowrap">{rupiah(p.price)}</td>
                      <td className="py-2 pr-2 sm:pr-4 text-right font-bold text-green-700 whitespace-nowrap">{rupiah(p.inspector_fee)}</td>
                      <td className="py-2 text-right text-slate-500 whitespace-nowrap">{rupiah(p.platform_fee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[11px] text-slate-400 mt-3">
                Perubahan hanya berlaku untuk inspeksi yang diselesaikan setelah disimpan.
                Penghasilan yang sudah tercatat tidak dihitung ulang.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex gap-2 mb-6">
        {([["pending", "Menunggu"], ["approved", "Dibayar"], ["rejected", "Ditolak"], ["all", "Semua"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`px-4 py-2 rounded-full text-sm font-bold transition-all ${filter === k ? "bg-blue-600 text-white shadow" : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50"}`}>{l}</button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
      ) : claims.length === 0 ? (
        <div className="py-20 text-center text-slate-400 font-medium">Tidak ada klaim pada filter ini.</div>
      ) : (
        <div className="space-y-3">
          {claims.map((c) => (
            <Card key={c.id} className="border-none shadow-sm rounded-2xl">
              <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-black text-slate-800">{c.inspector_name}</p>
                    <p className="text-[11px] text-slate-400">{c.inspector_email} • Diajukan {formatTanggal(c.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <p className="text-xl font-black text-slate-800">{rupiah(c.amount)}</p>
                    {c.status === "pending" ? (
                      <div className="flex gap-2">
                        <Button onClick={() => { setBayarTarget(c); setBukti(null); setCatatan(""); }} disabled={busyId === c.id || !c.bank_account_number}
                          title={!c.bank_account_number ? "Inspektor belum mengisi rekening pencairan" : undefined}
                          className="bg-green-600 hover:bg-green-700 rounded-xl gap-1 font-bold">
                          <Check size={16} /> Setujui & Transfer
                        </Button>
                        <Button onClick={() => { setTolakTarget(c); setAlasan(""); }} disabled={busyId === c.id} variant="outline" className="rounded-xl gap-1 font-bold text-red-600 border-red-200 hover:bg-red-50">
                          <X size={16} /> Tolak
                        </Button>
                      </div>
                    ) : (
                      <span className={`text-xs font-bold px-3 py-1 rounded-full ring-1 ${c.status === "approved" ? "bg-green-50 text-green-600 ring-green-200" : "bg-red-50 text-red-600 ring-red-200"}`}>
                        {c.status === "approved" ? "Dibayar" : "Ditolak"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                  {c.bank_account_number ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Rekening</span>
                      <span className="font-bold text-slate-800">{c.bank_name}</span>
                      <button onClick={() => salin(c.bank_account_number)} className="flex items-center gap-1 font-mono font-bold text-slate-700 hover:text-blue-600">
                        {c.bank_account_number} <Copy size={12} />
                      </button>
                      <span className="text-xs text-slate-500">a.n. {c.bank_account_name}</span>
                    </div>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-bold text-amber-700">
                      <AlertTriangle size={14} /> Inspektor belum mengisi rekening pencairan
                    </span>
                  )}
                  {c.status !== "pending" && c.processed_at && (
                    <span className="text-xs text-slate-500">Diproses {formatTanggal(c.processed_at)}{c.processed_by_name ? ` oleh ${c.processed_by_name}` : ""}</span>
                  )}
                  {c.admin_note && (
                    <span className="text-xs text-slate-500"><b className="text-slate-600">{c.status === "rejected" ? "Alasan" : "Catatan"}:</b> {c.admin_note}</span>
                  )}
                  {c.proof_image && (
                    <a href={getFileUrl(`/uploads/${c.proof_image}`)} target="_blank" rel="noreferrer" className="text-xs font-bold text-blue-600 hover:underline">
                      Lihat bukti transfer
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Konfirmasi transfer pencairan — bukti wajib */}
      <Dialog open={!!bayarTarget} onOpenChange={(o) => !busyId && !o && setBayarTarget(null)}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Banknote size={20} className="text-green-600" /> Konfirmasi Transfer Pencairan
            </DialogTitle>
            <DialogDescription className="pt-1">
              Transfer {bayarTarget ? rupiah(bayarTarget.amount) : ""} ke rekening di bawah, lalu unggah bukti transfernya.
              Inspektor akan menerima notifikasi dan email beserta bukti tersebut.
            </DialogDescription>
          </DialogHeader>
          {bayarTarget && (
            <div className="rounded-2xl border border-slate-200 p-4">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Rekening Tujuan</p>
              <p className="font-bold text-slate-900">{bayarTarget.bank_name}</p>
              <p className="font-mono font-bold text-slate-700">{bayarTarget.bank_account_number}</p>
              <p className="text-xs text-slate-500">a.n. {bayarTarget.bank_account_name}</p>
            </div>
          )}
          <div className="space-y-4 py-2">
            <div>
              <Label>Bukti Transfer (wajib)</Label>
              <div className="mt-2 flex items-center gap-2">
                <Input type="file" accept="image/*" onChange={(e) => setBukti(e.target.files?.[0] || null)} className="rounded-xl" />
                {bukti && <Upload size={16} className="text-green-600 shrink-0" />}
              </div>
            </div>
            <div>
              <Label>Catatan (opsional)</Label>
              <Textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={255}
                placeholder="Contoh: ditransfer via BCA, ref 88123." className="mt-2 rounded-xl" />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="flex-1 rounded-xl font-bold" onClick={() => setBayarTarget(null)} disabled={!!busyId}>Batal</Button>
            <Button className="flex-1 bg-green-600 hover:bg-green-700 rounded-xl font-bold gap-1" disabled={!!busyId || !bukti} onClick={bayar}>
              {busyId ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />} Konfirmasi Sudah Ditransfer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tolak klaim — alasan wajib */}
      <Dialog open={!!tolakTarget} onOpenChange={(o) => !busyId && !o && setTolakTarget(null)}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600"><X size={20} /> Tolak Pencairan</DialogTitle>
            <DialogDescription className="pt-1">
              Saldo {tolakTarget ? rupiah(tolakTarget.amount) : ""} akan kembali tersedia bagi inspektor. Alasan dikirim ke inspektor.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Label>Alasan Penolakan</Label>
            <Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} maxLength={255}
              placeholder="Contoh: nama pemilik rekening tidak sesuai dengan nama inspektor." className="mt-2 rounded-xl" />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="flex-1 rounded-xl font-bold" onClick={() => setTolakTarget(null)} disabled={!!busyId}>Batal</Button>
            <Button className="flex-1 bg-red-600 hover:bg-red-700 rounded-xl font-bold" disabled={!!busyId || !alasan.trim()} onClick={tolak}>
              {busyId ? <Loader2 className="animate-spin" size={16} /> : <X size={16} />} Tolak
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
