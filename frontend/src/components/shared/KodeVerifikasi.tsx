import { useEffect, useRef, useState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const JEDA_KIRIM_ULANG = 60; // detik, sama dengan aturan server (utils/kodeEmail.js)

/** Kotak isian kode 6 digit dari email. Memanggil onLengkap saat 6 digit terisi. */
export function InputKode({ value, onChange, onLengkap, disabled, autoFocus = true }: {
  value: string; onChange: (v: string) => void; onLengkap?: (v: string) => void; disabled?: boolean; autoFocus?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) setTimeout(() => ref.current?.focus(), 50); }, [autoFocus]);
  return (
    <input
      ref={ref}
      value={value}
      disabled={disabled}
      onChange={(e) => {
        const v = e.target.value.replace(/\D/g, "").slice(0, 6);
        onChange(v);
        if (v.length === 6) onLengkap?.(v);
      }}
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="000000"
      aria-label="Kode verifikasi 6 digit"
      className="h-14 w-full rounded-xl border border-slate-200 bg-white text-center font-mono text-2xl font-black tracking-[0.5em] text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:opacity-60"
    />
  );
}

/** Tombol "Kirim ulang kode" dengan hitung mundur. */
export function KirimUlangKode({ onKirim, mulaiDari = JEDA_KIRIM_ULANG }: { onKirim: () => Promise<void>; mulaiDari?: number }) {
  const [sisa, setSisa] = useState(mulaiDari);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (sisa <= 0) return;
    const t = setTimeout(() => setSisa((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [sisa]);
  return (
    <button
      type="button"
      disabled={sisa > 0 || busy}
      onClick={async () => {
        setBusy(true);
        try { await onKirim(); setSisa(JEDA_KIRIM_ULANG); } finally { setBusy(false); }
      }}
      className={cn("text-sm font-semibold", sisa > 0 || busy ? "text-slate-400" : "text-blue-600 hover:underline")}
    >
      {busy ? "Mengirim…" : sisa > 0 ? `Kirim ulang kode (${sisa} dtk)` : "Kirim ulang kode"}
    </button>
  );
}

/**
 * Jendela kode konfirmasi untuk aksi penting (mis. pencairan saldo, ganti rekening).
 * onKonfirmasi menerima kode 6 digit; lempar error agar jendela tetap terbuka.
 */
export function DialogKodeEmail({ open, onOpenChange, judul, email, keterangan, onKonfirmasi, onKirimUlang }: {
  open: boolean; onOpenChange: (o: boolean) => void; judul: string; email?: string; keterangan?: string;
  onKonfirmasi: (kode: string) => Promise<void>; onKirimUlang: () => Promise<void>;
}) {
  const [kode, setKode] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setKode(""); }, [open]);

  const kirim = async (k = kode) => {
    if (k.length !== 6 || busy) return;
    setBusy(true);
    try { await onKonfirmasi(k); } catch { setKode(""); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <DialogContent className="max-w-sm rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black text-slate-900">
            <MailCheck size={20} className="text-blue-600" /> {judul}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-1">
          <p className="text-sm text-slate-500">
            Masukkan 6 digit kode yang kami kirim ke <b className="text-slate-700">{email || "email Anda"}</b>. Kode berlaku 10 menit.
          </p>
          {keterangan && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{keterangan}</p>}
          <InputKode value={kode} onChange={setKode} onLengkap={kirim} disabled={busy} />
          <div className="text-center"><KirimUlangKode onKirim={onKirimUlang} /></div>
        </div>
        <DialogFooter className="flex gap-2 sm:gap-2">
          <Button variant="outline" className="flex-1 rounded-xl" disabled={busy} onClick={() => onOpenChange(false)}>Batal</Button>
          <Button className="flex-1 rounded-xl bg-blue-600 font-bold" disabled={kode.length !== 6 || busy} onClick={() => kirim()}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : "Konfirmasi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
