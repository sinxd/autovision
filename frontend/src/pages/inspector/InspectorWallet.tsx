import InspectorLayout from "@/components/layout/InspectorLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Wallet, TrendingUp, Clock, Loader2, ArrowDownCircle, ArrowUpCircle, Landmark, Pencil, Save, X, AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import api, { getFileUrl } from "@/lib/api";
import { toast } from "sonner";
import { formatTanggal } from "@/lib/utils";
import { RupiahInput } from "@/components/shared/RupiahInput";
import { DialogKodeEmail } from "@/components/shared/KodeVerifikasi";

const rupiah = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;
const kosong = { bank_name: "", bank_account_number: "", bank_account_name: "" };

export default function InspectorWallet() {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [amount, setAmount] = useState(0); // angka murni; tampilan diberi titik ribuan
  const [busy, setBusy] = useState(false);

  // Rekening pencairan: wajib diisi sebelum mengajukan klaim.
  const [editRek, setEditRek] = useState(false);
  const [rek, setRek] = useState(kosong);
  const [savingRek, setSavingRek] = useState(false);

  // Kode konfirmasi dari email untuk ganti rekening & pengajuan pencairan.
  // Server membalas 428 { butuh_kode } lalu permintaan diulang dengan menyertakan kode.
  const [konfirmasi, setKonfirmasi] = useState<null | { jenis: "rekening" | "pencairan"; email?: string }>(null);

  const load = async () => {
    try {
      const res = await api.get("/wallet");
      setData(res.data);
      if (!res.data?.bank) setEditRek(true); // belum ada rekening -> langsung tampilkan form
    } catch (e) {
      console.error(e);
    } finally { setIsLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const bukaEditRek = () => {
    setRek(data?.bank ? { ...data.bank } : kosong);
    setEditRek(true);
  };

  // Tanpa kode: server mengirim kode ke email (428). Dengan kode: perubahan disimpan.
  const simpanRek = async (kode?: string) => {
    setSavingRek(true);
    try {
      const res = await api.put("/wallet/bank", { ...rek, ...(kode ? { kode } : {}) });
      toast.success(res.data?.message || "Rekening pencairan tersimpan.");
      // Perbarui data lokal dulu agar tampilan rekening tidak membaca data lama.
      setData((d: any) => ({ ...d, bank: res.data?.bank || { ...rek } }));
      setEditRek(false);
      setKonfirmasi(null);
      await load();
    } catch (e: any) {
      if (e.response?.status === 428 && e.response?.data?.butuh_kode) {
        setKonfirmasi({ jenis: "rekening", email: e.response.data.email });
        toast.info(e.response.data.message);
        return;
      }
      toast.error(e.response?.data?.message || "Gagal menyimpan rekening.");
      if (kode) throw e;
    } finally { setSavingRek(false); }
  };

  const submitClaim = async (kode?: string) => {
    const amt = amount;
    if (!amt || amt <= 0) { toast.error("Masukkan nominal yang valid."); return; }
    setBusy(true);
    try {
      await api.post("/wallet/claim", { amount: amt, ...(kode ? { kode } : {}) });
      toast.success("Klaim diajukan. Menunggu persetujuan admin.");
      setAmount(0);
      setKonfirmasi(null);
      await load();
    } catch (e: any) {
      if (e.response?.status === 428 && e.response?.data?.butuh_kode) {
        setKonfirmasi({ jenis: "pencairan", email: e.response.data.email });
        toast.info(e.response.data.message);
        return;
      }
      toast.error(e.response?.data?.message || "Gagal mengajukan klaim.");
      if (e.response?.data?.code === "BANK_REQUIRED") bukaEditRek();
      if (kode) throw e;
    } finally { setBusy(false); }
  };

  // Kirim ulang kode = ulangi permintaan tanpa kode.
  const kirimUlangKode = async () => {
    try {
      if (konfirmasi?.jenis === "rekening") await api.put("/wallet/bank", rek);
      else await api.post("/wallet/claim", { amount });
    } catch (e: any) {
      if (e.response?.status === 428) { toast.success(e.response.data.message); return; }
      toast.error(e.response?.data?.message || "Gagal mengirim ulang kode.");
      throw e;
    }
  };

  // approved = admin sudah mentransfer dana beserta bukti transfer.
  const statusChip = (s: string) => {
    const map: Record<string, string> = {
      approved: "bg-green-50 text-green-600 ring-green-200",
      pending: "bg-amber-50 text-amber-600 ring-amber-200",
      rejected: "bg-red-50 text-red-600 ring-red-200",
    };
    const label: Record<string, string> = { approved: "Dibayar", pending: "Menunggu", rejected: "Ditolak" };
    return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ring-1 ${map[s] || "bg-slate-100 text-slate-500"}`}>{label[s] || s}</span>;
  };

  const adaRek = !!data?.bank;

  return (
    <InspectorLayout>
      <PageHeader title="Saldo Saya" subtitle="Penghasilan inspeksi dan pengajuan pencairan." />

      {isLoading ? (
        <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <Card className="border-none shadow-xl shadow-blue-100/50 rounded-3xl bg-gradient-to-br from-blue-600 to-blue-700 text-white">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-blue-100 text-xs font-bold uppercase tracking-widest"><Wallet size={14} /> Saldo Tersedia</div>
                <p className="text-3xl font-black mt-2">{rupiah(data?.available)}</p>
              </CardContent>
            </Card>
            <Card className="border-none shadow-sm rounded-3xl">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-slate-400 text-xs font-bold uppercase tracking-widest"><TrendingUp size={14} /> Total Penghasilan</div>
                <p className="text-2xl font-black mt-2 text-slate-800">{rupiah(data?.earned)}</p>
              </CardContent>
            </Card>
            <Card className="border-none shadow-sm rounded-3xl">
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-slate-400 text-xs font-bold uppercase tracking-widest"><Clock size={14} /> Klaim Diproses</div>
                <p className="text-2xl font-black mt-2 text-slate-800">{rupiah(data?.pending)}</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {/* Rekening pencairan */}
            <Card className="border-none shadow-sm rounded-3xl">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-1">
                  <p className="font-black text-slate-800 flex items-center gap-2"><Landmark size={18} /> Rekening Pencairan</p>
                  {adaRek && !editRek && (
                    <Button variant="ghost" size="sm" onClick={bukaEditRek} className="rounded-xl gap-1 text-blue-600 font-bold">
                      <Pencil size={14} /> Ubah
                    </Button>
                  )}
                </div>
                <p className="text-sm text-slate-400 mb-4">Admin mentransfer pencairan saldo ke rekening ini.</p>
                {editRek || !adaRek ? (
                  <div className="space-y-3">
                    {!adaRek && (
                      <div className="flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 p-3">
                        <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />
                        <p className="text-xs text-amber-800">Isi rekening terlebih dahulu sebelum mengajukan pencairan.</p>
                      </div>
                    )}
                    <Input placeholder="Nama bank (mis. BCA)" maxLength={60} value={rek.bank_name}
                      onChange={(e) => setRek({ ...rek, bank_name: e.target.value })} className="rounded-xl" />
                    <Input placeholder="Nomor rekening" inputMode="numeric" maxLength={40} value={rek.bank_account_number}
                      onChange={(e) => setRek({ ...rek, bank_account_number: e.target.value })} className="rounded-xl" />
                    <Input placeholder="Nama pemilik rekening" maxLength={100} value={rek.bank_account_name}
                      onChange={(e) => setRek({ ...rek, bank_account_name: e.target.value })} className="rounded-xl" />
                    <div className="flex gap-2">
                      <Button onClick={() => simpanRek()} disabled={savingRek} className="bg-blue-600 rounded-xl font-bold gap-2">
                        {savingRek ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Simpan Rekening
                      </Button>
                      {adaRek && (
                        <Button variant="outline" onClick={() => setEditRek(false)} className="rounded-xl font-bold gap-1">
                          <X size={16} /> Batal
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="font-bold text-slate-900">{data.bank.bank_name}</p>
                    <p className="font-mono font-bold text-slate-700">{data.bank.bank_account_number}</p>
                    <p className="text-xs text-slate-500 mt-0.5">a.n. {data.bank.bank_account_name}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Ajukan pencairan */}
            <Card className="border-none shadow-sm rounded-3xl">
              <CardContent className="p-6">
                <p className="font-black text-slate-800 mb-1">Ajukan Pencairan</p>
                <p className="text-sm text-slate-400 mb-4">Maksimal sebesar saldo tersedia. Pengajuan akan ditinjau admin.</p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1">
                    <RupiahInput value={amount} onValueChange={setAmount} placeholder="Nominal (Rp)"
                      disabled={!adaRek} className="py-6 rounded-xl font-bold" />
                  </div>
                  <Button onClick={() => submitClaim()} disabled={busy || !adaRek} className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl font-bold px-8 py-6 gap-2">
                    {busy ? <Loader2 size={18} className="animate-spin" /> : <>Ajukan <ArrowUpCircle size={18} /></>}
                  </Button>
                </div>
                {!adaRek && <p className="text-xs text-amber-700 mt-3">Lengkapi rekening pencairan terlebih dahulu.</p>}
              </CardContent>
            </Card>
          </div>

          <Card className="border-none shadow-sm rounded-3xl">
            <CardContent className="p-6">
              <p className="font-black text-slate-800 mb-4">Riwayat Transaksi</p>
              {(!data?.transactions || data.transactions.length === 0) ? (
                <p className="text-sm text-slate-400 py-8 text-center">Belum ada transaksi.</p>
              ) : (
                <div className="space-y-2">
                  {data.transactions.map((t: any) => (
                    <div key={t.id} className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-50">
                      <div className="flex items-center gap-3 min-w-0">
                        {t.type === "earning" ? <ArrowDownCircle className="text-green-600 shrink-0" size={20} /> : <ArrowUpCircle className="text-blue-600 shrink-0" size={20} />}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-700">{t.type === "earning" ? (t.note || "Fee inspeksi") : "Pencairan"}</p>
                          <p className="text-[11px] text-slate-400">
                            {formatTanggal(t.created_at)}
                            {t.type === "claim" && t.bank_account_number && <> · ke {t.bank_name} {t.bank_account_number}</>}
                          </p>
                          {t.type === "claim" && t.status === "rejected" && t.admin_note && (
                            <p className="text-[11px] text-red-600">Alasan: {t.admin_note}</p>
                          )}
                          {t.type === "claim" && t.status === "approved" && t.admin_note && (
                            <p className="text-[11px] text-slate-500">Catatan admin: {t.admin_note}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`font-black ${t.type === "earning" ? "text-green-600" : "text-slate-700"}`}>{t.type === "earning" ? "+" : "-"}{rupiah(t.amount)}</p>
                        {t.type === "claim" && statusChip(t.status)}
                        {t.type === "claim" && t.status === "approved" && t.proof_image && (
                          <a href={getFileUrl(`/uploads/${t.proof_image}`)} target="_blank" rel="noreferrer"
                            className="block text-[11px] font-bold text-blue-600 hover:underline mt-1">
                            Lihat bukti transfer
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
      <DialogKodeEmail
        open={konfirmasi !== null}
        onOpenChange={(o) => { if (!o) setKonfirmasi(null); }}
        judul={konfirmasi?.jenis === "rekening" ? "Konfirmasi Ganti Rekening" : "Konfirmasi Pencairan"}
        email={konfirmasi?.email}
        keterangan={konfirmasi?.jenis === "rekening"
          ? `Rekening baru: ${rek.bank_name} ${rek.bank_account_number} a.n. ${rek.bank_account_name}`
          : `Nominal pencairan: ${rupiah(amount)}${data?.bank ? ` ke ${data.bank.bank_name} ${data.bank.bank_account_number}` : ""}`}
        onKonfirmasi={(kode) => (konfirmasi?.jenis === "rekening" ? simpanRek(kode) : submitClaim(kode))}
        onKirimUlang={kirimUlangKode}
      />
    </InspectorLayout>
  );
}
