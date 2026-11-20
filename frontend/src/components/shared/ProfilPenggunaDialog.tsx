import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Mail, Phone, MapPin, CalendarDays, Wallet, ClipboardCheck, Star, MessageCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import api from "@/lib/api";
import { formatTanggal } from "@/lib/utils";
import { normalisasiTelepon } from "@/lib/telepon";

/**
 * Jendela profil pengguna.
 * - lengkap = true  (admin): data dari /admin/users/:id/profile — email, telepon, status akun, statistik.
 * - lengkap = false (customer/inspektor di halaman chat): data dari /chat/profile/:id — hanya info yang
 *   pantas dilihat lawan chat (inspektor: kota tugas & rating; customer: nomor telepon untuk inspektor).
 */
export function ProfilPenggunaDialog({ userId, onClose, lengkap = false }: {
  userId: number | string | null;
  onClose: () => void;
  lengkap?: boolean;
}) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (userId == null) return;
    let batal = false;
    setLoading(true);
    setData(null);
    api.get(lengkap ? `/admin/users/${userId}/profile` : `/chat/profile/${userId}`)
      .then((res) => { if (!batal) setData(res.data); })
      .catch((error: any) => {
        if (batal) return;
        toast.error(error.response?.data?.message || "Gagal memuat profil.");
        onClose();
      })
      .finally(() => { if (!batal) setLoading(false); });
    return () => { batal = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, lengkap]);

  return (
    <Dialog open={userId != null} onOpenChange={(buka) => { if (!buka) onClose(); }}>
      <DialogContent className={lengkap ? "max-w-lg rounded-2xl max-h-[85vh] overflow-y-auto" : "max-w-sm rounded-2xl"}>
        <DialogHeader>
          <DialogTitle className="text-lg font-black">{lengkap ? "Profil User" : "Profil"}</DialogTitle>
        </DialogHeader>
        {loading || !data ? (
          <div className="py-12 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={32} /></div>
        ) : lengkap ? (
          <ProfilLengkap data={data} />
        ) : (
          <ProfilSingkat p={data} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ProfilLengkap({ data }: { data: any }) {
    const u = data.user;
    const s = data.stats || {};
    const recent = data.recent || [];
    const fmtRp = (n: any) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
    const STATUS_LABEL: Record<string, string> = {
        pending: 'Pending', confirmed: 'Terkonfirmasi', in_progress: 'Sedang Jalan',
        pending_review: 'Menunggu Verifikasi', completed: 'Selesai',
        cancelled: 'Dibatalkan', needs_reschedule: 'Perlu Jadwal Ulang',
    };
    return (
        <div className="space-y-5">
            {/* Identitas */}
            <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16">
                    <AvatarImage src={u.avatar || undefined} />
                    <AvatarFallback className="text-lg font-black bg-blue-100 text-blue-700">{(u.name || '?').charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-slate-800 text-base">{u.name}</span>
                        <Badge variant="outline" className="capitalize">{u.role}</Badge>
                        <Badge className={u.is_active ? 'bg-green-100 text-green-700 border-green-200' : 'bg-red-100 text-red-700 border-red-200'}>
                            {u.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                    </div>
                    <div className="text-sm text-slate-500 flex items-center gap-1.5 mt-1"><Mail size={13} /> {u.email}</div>
                    {u.phone && <div className="text-sm text-slate-500 flex items-center gap-1.5 mt-0.5"><Phone size={13} /> {u.phone}</div>}
                    {u.role === 'inspector' && (
                        <div className="text-sm text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <MapPin size={13} /> Bertugas di {u.city_name || <span className="text-amber-600 font-semibold">belum ditentukan</span>}
                        </div>
                    )}
                    <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-1"><CalendarDays size={12} /> Terdaftar {formatTanggal(u.created_at)}</div>
                </div>
            </div>

            {/* Statistik sesuai role */}
            {u.role === 'customer' && (
                <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-50 border p-3">
                        <div className="text-[11px] font-bold text-slate-400 uppercase">Total Booking</div>
                        <div className="text-xl font-black text-slate-800">{s.total_booking ?? 0}</div>
                        <div className="text-[11px] text-slate-500">{s.booking_selesai ?? 0} selesai • {s.booking_batal ?? 0} batal</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border p-3">
                        <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center gap-1"><Wallet size={11} /> Total Transaksi</div>
                        <div className="text-xl font-black text-slate-800">{fmtRp(s.total_transaksi)}</div>
                        <div className="text-[11px] text-slate-500">dari booking berstatus lunas</div>
                    </div>
                </div>
            )}
            {u.role === 'inspector' && (
                <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-slate-50 border p-3">
                        <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center gap-1"><ClipboardCheck size={11} /> Selesai</div>
                        <div className="text-xl font-black text-slate-800">{s.inspeksi_selesai ?? 0}</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border p-3">
                        <div className="text-[11px] font-bold text-slate-400 uppercase">Tugas Aktif</div>
                        <div className="text-xl font-black text-slate-800">{s.tugas_aktif ?? 0}</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border p-3">
                        <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center gap-1"><Star size={11} className="text-amber-500" /> Rating</div>
                        <div className="text-xl font-black text-slate-800">{s.avg_rating ?? '-'}</div>
                        <div className="text-[11px] text-slate-500">{s.total_review ?? 0} ulasan</div>
                    </div>
                </div>
            )}

            {/* Aktivitas terakhir */}
            {u.role === 'customer' && recent.length > 0 && (
                <div className="space-y-2">
                    <div className="text-xs font-black text-slate-500 uppercase tracking-widest">Booking Terakhir</div>
                    {recent.map((b: any, i: number) => (
                        <div key={i} className="rounded-xl border p-3 text-sm flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="font-bold text-slate-700 truncate">{b.booking_number}</div>
                                <div className="text-xs text-slate-500 truncate">
                                    {[b.brand_name, b.model_name].filter(Boolean).join(' ') || (b.vehicle_type === 'motor' ? 'Motor' : 'Mobil')}
                                    {b.scheduled_date ? ` • ${formatTanggal(b.scheduled_date)}` : ''}
                                </div>
                            </div>
                            <Badge variant="outline" className="shrink-0">{STATUS_LABEL[b.status] || b.status}</Badge>
                        </div>
                    ))}
                </div>
            )}
            {u.role === 'inspector' && recent.length > 0 && (
                <div className="space-y-2">
                    <div className="text-xs font-black text-slate-500 uppercase tracking-widest">Ulasan Terbaru</div>
                    {recent.map((r: any, i: number) => (
                        <div key={i} className="rounded-xl border p-3 text-sm">
                            <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-700">{r.customer_name}</span>
                                <span className="flex items-center gap-0.5 text-amber-500 font-black">
                                    <Star size={13} fill="currentColor" /> {r.rating}
                                </span>
                            </div>
                            {r.comment && <p className="text-xs text-slate-500 mt-1">{r.comment}</p>}
                            <div className="text-[11px] text-slate-400 mt-1">{formatTanggal(r.created_at)}</div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

const PERAN: Record<string, string> = { admin: "Admin AutoVision", inspector: "Inspektor", customer: "Customer" };

function ProfilSingkat({ p }: { p: any }) {
  const nomorWa = p.phone ? normalisasiTelepon(p.phone).replace(/^0/, "62") : "";
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center text-center gap-3 pt-1">
        <Avatar className="h-20 w-20">
          <AvatarImage src={p.avatar || undefined} />
          <AvatarFallback className="text-2xl font-black bg-blue-100 text-blue-700">{(p.name || "?").charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div>
          <div className="font-black text-slate-800 text-lg">{p.name}</div>
          <Badge variant="outline" className="mt-1">{PERAN[p.role] || p.role}</Badge>
        </div>
      </div>

      {p.role === "inspector" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 border p-3">
            <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center gap-1"><MapPin size={11} /> Kota Tugas</div>
            <div className="font-black text-slate-800 mt-0.5">{p.city_name || "-"}</div>
          </div>
          <div className="rounded-xl bg-slate-50 border p-3">
            <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center gap-1"><Star size={11} className="text-amber-500" /> Rating</div>
            <div className="font-black text-slate-800 mt-0.5">{p.avg_rating ?? "-"}</div>
            <div className="text-[11px] text-slate-500">{p.total_review ?? 0} ulasan</div>
          </div>
        </div>
      )}

      {p.role === "customer" && "phone" in p && (
        <div className="rounded-xl bg-slate-50 border p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center gap-1"><Phone size={11} /> Nomor Telepon</div>
            <div className="font-black text-slate-800 mt-0.5">{p.phone || "-"}</div>
          </div>
          {nomorWa && (
            <a href={`https://wa.me/${nomorWa}`} target="_blank" rel="noopener noreferrer"
               className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-green-600 hover:bg-green-700 px-3 py-2 text-xs font-bold text-white">
              <MessageCircle size={14} /> WhatsApp
            </a>
          )}
        </div>
      )}

      {p.role === "admin" && (
        <p className="text-sm text-slate-500 text-center">Tim layanan AutoVision. Jam operasional: Senin – Sabtu, 08.00 – 17.00 WIB.</p>
      )}
    </div>
  );
}
