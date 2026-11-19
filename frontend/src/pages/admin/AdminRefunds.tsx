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
import { Loader2, Check, X, Banknote, Copy, AlertTriangle, Clock, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import api, { getFileUrl } from "@/lib/api";
import { toast } from "sonner";
import { formatTanggal } from "@/lib/utils";

const rupiah = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

const STATUS_META: Record<string, { label: string; cls: string }> = {
  pending: { label: "Menunggu Diproses", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  processing: { label: "Sedang Diproses", cls: "bg-blue-50 text-blue-700 ring-blue-200" },
  completed: { label: "Selesai", cls: "bg-green-50 text-green-700 ring-green-200" },
  rejected: { label: "Ditolak", cls: "bg-red-50 text-red-700 ring-red-200" },
  not_eligible: { label: "Tidak Berhak Refund", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
};

// Pembatalan < 24 jam sebelum jadwal tetap tercatat (status not_eligible),
// jadi diberi tab sendiri agar tidak terkesan "tidak masuk ke refund".
const FILTERS: { key: string; label: string }[] = [
  { key: "pending", label: "Menunggu" },
  { key: "processing", label: "Diproses" },
  { key: "completed", label: "Selesai" },
  { key: "rejected", label: "Ditolak" },
  { key: "not_eligible", label: "Tidak Berhak" },
  { key: "all", label: "Semua" },
];

export default function AdminRefunds() {
  const [refunds, setRefunds] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [filter, setFilter] = useState("pending");

  // Dialog "tandai selesai" — butuh bukti transfer.
  const [target, setTarget] = useState<any>(null);
  const [adminNote, setAdminNote] = useState("");
  const [proof, setProof] = useState<File | null>(null);

  // Dialog tolak
  const [rejectTarget, setRejectTarget] = useState<any>(null);
  const [rejectNote, setRejectNote] = useState("");

  const load = async () => {
    setIsLoading(true);
    try {
      const res = await api.get(`/admin/refunds?status=${filter}`);
      setRefunds(res.data);
    } catch (e) {
      toast.error("Gagal memuat data refund.");
    } finally {
      setIsLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [filter]);

  const salin = (teks: string) => {
    navigator.clipboard?.writeText(teks);
    toast.success("Nomor rekening disalin.");
  };

  const kirim = async (id: number, action: string, note?: string, file?: File | null) => {
    setBusyId(id);
    try {
      // Bukti transfer dikirim sebagai multipart bila ada.
      if (file) {
        const fd = new FormData();
        fd.append("action", action);
        if (note) fd.append("admin_note", note);
        fd.append("proof", file);
        await api.put(`/admin/refunds/${id}`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      } else {
        await api.put(`/admin/refunds/${id}`, { action, admin_note: note });
      }
      toast.success("Status refund diperbarui. Customer sudah diberi tahu lewat email.");
      setTarget(null); setRejectTarget(null);
      setAdminNote(""); setRejectNote(""); setProof(null);
      await load();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal memproses refund.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout>
      <PageHeader
        title="Pengembalian Dana (Refund)"
        subtitle="Proses pengembalian dana untuk booking berbayar yang dibatalkan."
      />

      <div className="flex flex-wrap gap-2 mb-6">
        {FILTERS.map((f) => (
          <Button
            key={f.key}
            size="sm"
            variant={filter === f.key ? "default" : "outline"}
            onClick={() => setFilter(f.key)}
            className="rounded-full font-bold"
          >
            {f.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-blue-600" size={32} /></div>
      ) : refunds.length === 0 ? (
        <Card className="border-none shadow-sm rounded-3xl">
          <CardContent className="p-12 text-center text-slate-400">
            <Banknote size={40} className="mx-auto mb-3 opacity-40" />
            <p className="font-bold">Tidak ada permintaan refund pada filter ini.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {refunds.map((r) => {
            const meta = STATUS_META[r.status] || STATUS_META.pending;
            const bisaDiproses = ["pending", "processing"].includes(r.status);
            return (
              <Card key={r.id} className="border-none shadow-sm rounded-3xl overflow-hidden">
                <CardContent className="p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-full uppercase tracking-widest">
                          {r.booking_number}
                        </span>
                        <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </div>
                      <p className="font-black text-slate-900 text-lg">{r.customer_name}</p>
                      <p className="text-xs text-slate-500">{r.customer_email} · {r.customer_phone || "-"}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Nominal Refund</p>
                      <p className="text-2xl font-black text-slate-900">{rupiah(r.refund_amount)}</p>
                      <p className="text-[11px] text-slate-400">
                        {r.refund_percent}% dari {rupiah(r.gross_amount)}
                      </p>
                    </div>
                  </div>

                  {/* Metode bayar asal: menentukan apakah bisa lewat API atau wajib manual */}
                  {!r.refundable_via_api && r.status !== "not_eligible" && (
                    <div className="flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 p-3 mb-4">
                      <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />
                      <p className="text-xs text-amber-800 leading-relaxed">
                        Dibayar via <b>{r.payment_type || "metode tidak tercatat"}</b> — tidak bisa direfund
                        otomatis lewat Midtrans. Transfer manual ke rekening di bawah.
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Rekening Tujuan</p>
                      {r.bank_account_number ? (
                        <>
                          <p className="font-bold text-slate-900">{r.bank_name}</p>
                          <button
                            onClick={() => salin(r.bank_account_number)}
                            className="flex items-center gap-1.5 font-mono font-bold text-slate-700 hover:text-blue-600"
                          >
                            {r.bank_account_number} <Copy size={13} />
                          </button>
                          <p className="text-xs text-slate-500 mt-0.5">a.n. {r.bank_account_name}</p>
                        </>
                      ) : (
                        <p className="text-sm text-slate-400 italic">Belum diisi customer</p>
                      )}
                    </div>
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Kebijakan</p>
                      <p className="text-xs text-slate-600 leading-relaxed">{r.policy_note}</p>
                      <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
                        <Clock size={12} /> Jadwal: {formatTanggal(r.scheduled_date)} · {String(r.scheduled_time || "").substring(0, 5)}
                      </p>
                    </div>
                  </div>

                  {r.cancel_reason && (
                    <p className="text-xs text-slate-500 mb-4">
                      <span className="font-bold text-slate-600">Alasan customer: </span>{r.cancel_reason}
                    </p>
                  )}
                  {r.admin_note && (
                    <p className="text-xs text-slate-500 mb-4">
                      <span className="font-bold text-slate-600">Catatan admin: </span>{r.admin_note}
                    </p>
                  )}
                  {r.proof_image && (
                    <a
                      href={getFileUrl(`/uploads/${r.proof_image}`)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-xs font-bold text-blue-600 hover:underline mb-4"
                    >
                      Lihat bukti transfer
                    </a>
                  )}

                  {bisaDiproses && (
                    <div className="flex flex-wrap gap-2 pt-4 border-t">
                      {r.status === "pending" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === r.id}
                          onClick={() => kirim(r.id, "process")}
                          className="rounded-xl font-bold"
                        >
                          {busyId === r.id ? <Loader2 className="animate-spin" size={14} /> : <Clock size={14} />}
                          Tandai Sedang Diproses
                        </Button>
                      )}
                      <Button
                        size="sm"
                        disabled={busyId === r.id}
                        onClick={() => { setTarget(r); setAdminNote(""); setProof(null); }}
                        className="bg-green-600 hover:bg-green-700 rounded-xl font-bold"
                      >
                        <Check size={14} /> Sudah Ditransfer
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === r.id}
                        onClick={() => { setRejectTarget(r); setRejectNote(""); }}
                        className="rounded-xl font-bold text-red-600 border-red-200 hover:bg-red-50"
                      >
                        <X size={14} /> Tolak
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Konfirmasi selesai + bukti transfer */}
      <Dialog open={!!target} onOpenChange={(o) => !busyId && !o && setTarget(null)}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Banknote size={20} className="text-green-600" /> Konfirmasi Transfer
            </DialogTitle>
            <DialogDescription className="pt-1">
              Pastikan dana {target ? rupiah(target.refund_amount) : ""} sudah benar-benar ditransfer.
              Customer akan menerima email konfirmasi.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Bukti Transfer (opsional)</Label>
              <div className="mt-2 flex items-center gap-2">
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setProof(e.target.files?.[0] || null)}
                  className="rounded-xl"
                />
                {proof && <Upload size={16} className="text-green-600 shrink-0" />}
              </div>
            </div>
            <div>
              <Label>Catatan (opsional)</Label>
              <Textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Contoh: ditransfer via BCA 12 Sep 2026, ref 88123."
                className="mt-2 rounded-xl"
                maxLength={255}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="flex-1 rounded-xl font-bold" onClick={() => setTarget(null)} disabled={!!busyId}>
              Batal
            </Button>
            <Button
              className="flex-1 bg-green-600 hover:bg-green-700 rounded-xl font-bold"
              disabled={!!busyId}
              onClick={() => kirim(target.id, "complete", adminNote, proof)}
            >
              {busyId ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />} Konfirmasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tolak refund */}
      <Dialog open={!!rejectTarget} onOpenChange={(o) => !busyId && !o && setRejectTarget(null)}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <X size={20} /> Tolak Permintaan Refund
            </DialogTitle>
            <DialogDescription className="pt-1">
              Alasan ini akan dikirim ke customer lewat email dan notifikasi.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Label>Alasan Penolakan</Label>
            <Textarea
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Contoh: pembatalan dilakukan setelah inspektor tiba di lokasi."
              className="mt-2 rounded-xl"
              maxLength={255}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="flex-1 rounded-xl font-bold" onClick={() => setRejectTarget(null)} disabled={!!busyId}>
              Batal
            </Button>
            <Button
              className="flex-1 bg-red-600 hover:bg-red-700 rounded-xl font-bold"
              disabled={!!busyId || !rejectNote.trim()}
              onClick={() => kirim(rejectTarget.id, "reject", rejectNote)}
            >
              {busyId ? <Loader2 className="animate-spin" size={16} /> : <X size={16} />} Tolak
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
