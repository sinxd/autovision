import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: string;
  className?: string;
  // Opsional: bila diisi, status 'pending' dibedakan menjadi
  // "Menunggu Pembayaran" (belum lunas) atau "Menunggu Inspektor" (sudah lunas).
  paymentStatus?: string | null;
}

export const StatusBadge = ({ status, className, paymentStatus }: StatusBadgeProps) => {
  const getStatusConfig = (status: string) => {
    switch (status.toLowerCase()) {
      case 'pending':
        if (paymentStatus === 'paid')
          return { label: 'Menunggu Inspektor', wrap: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500' };
        if (paymentStatus !== undefined)
          return { label: 'Menunggu Pembayaran', wrap: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-500' };
        return { label: 'Pending', wrap: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-500' };
      case 'confirmed':
        return { label: 'Terkonfirmasi', wrap: 'bg-blue-50 text-blue-700 ring-blue-200', dot: 'bg-blue-500' };
      case 'in progress':
      case 'in_progress':
        return { label: 'Sedang Berjalan', wrap: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' };
      case 'pending_review':
        return { label: 'Menunggu Verifikasi', wrap: 'bg-orange-50 text-orange-700 ring-orange-200', dot: 'bg-orange-500' };
      case 'completed':
        return { label: 'Selesai', wrap: 'bg-green-50 text-green-700 ring-green-200', dot: 'bg-green-500' };
      case 'cancelled':
        return { label: 'Dibatalkan', wrap: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' };
      case 'needs_reschedule':
        return { label: 'Perlu Jadwal Ulang', wrap: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' };
      case 'reschedule_pending':
        return { label: 'Menunggu Konfirmasi Jadwal', wrap: 'bg-amber-50 text-amber-800 ring-amber-300', dot: 'bg-amber-600' };
      default:
        return { label: status, wrap: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' };
    }
  };

  const config = getStatusConfig(status);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 whitespace-nowrap",
        config.wrap,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", config.dot)} />
      {config.label}
    </span>
  );
};

// ── Status pembayaran (kolom bookings.payment_status) ──
export const PAYMENT_META: Record<string, { label: string; wrap: string; dot: string }> = {
  unpaid: { label: 'Belum Dibayar', wrap: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' },
  pending: { label: 'Menunggu Pembayaran', wrap: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-500' },
  paid: { label: 'Lunas', wrap: 'bg-green-50 text-green-700 ring-green-200', dot: 'bg-green-500' },
  failed: { label: 'Pembayaran Gagal', wrap: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  expired: { label: 'Pembayaran Kedaluwarsa', wrap: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
  refund_pending: { label: 'Pengembalian Dana', wrap: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' },
};

export const PaymentBadge = ({ status, className }: { status?: string | null; className?: string }) => {
  const m = PAYMENT_META[status || 'unpaid'] || PAYMENT_META.unpaid;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 whitespace-nowrap",
        m.wrap,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
};

// Nama metode pembayaran dari Midtrans (kolom bookings.payment_type).
export const labelMetodeBayar = (tipe?: string | null) => {
  const t = String(tipe || '').toLowerCase();
  const peta: Record<string, string> = {
    qris: 'QRIS', gopay: 'GoPay', shopeepay: 'ShopeePay', bank_transfer: 'Transfer Bank (Virtual Account)',
    echannel: 'Mandiri Bill Payment', permata: 'Permata Virtual Account', credit_card: 'Kartu Kredit',
    cstore: 'Gerai Retail', akulaku: 'Akulaku', sandbox: 'Simulasi (Sandbox)',
  };
  return t ? (peta[t] || t) : null;
};
