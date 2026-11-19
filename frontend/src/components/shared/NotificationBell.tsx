import { useNavigate } from "react-router-dom";
import { useNotifications } from "@/context/NotificationContext";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Bell } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";

// Bell notifikasi + badge unread, dipakai di layout Inspektor & Admin.
export default function NotificationBell() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Menentukan halaman tujuan saat notifikasi diklik, sesuai jenis notifikasi
  // dan peran pengguna. Mengembalikan null bila tidak ada tujuan yang relevan.
  const tujuanNotifikasi = (notif: any): string | null => {
    const peran = user?.role;
    const judul = String(notif?.title || "").toLowerCase();
    const jenis = String(notif?.type || "").toLowerCase();
    const bookingId = notif?.booking_id;

    // Notifikasi percakapan -> halaman chat masing-masing peran.
    if (judul.includes("pesan") || jenis === "chat") {
      if (peran === "admin") return "/admin/chat";
      if (peran === "inspector") return "/inspector/chat";
      return "/customer/chat";
    }

    // Notifikasi terkait pemesanan.
    if (peran === "admin") return "/admin/bookings";
    if (peran === "inspector") {
      // Tugas yang sedang dikerjakan langsung menuju halaman inspeksinya.
      if (bookingId && (judul.includes("mulai") || judul.includes("inspeksi ditolak"))) {
        return `/inspector/inspection/${bookingId}`;
      }
      return "/inspector/bookings";
    }
    // Customer: bila ada nomor booking, buka detailnya; bila tidak, daftar booking.
    if (judul.includes("laporan") && bookingId) return `/customer/booking/${bookingId}/report`;
    return bookingId ? `/customer/booking/${bookingId}` : "/customer/booking";
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-10 w-10 text-slate-500 rounded-full hover:bg-slate-100 transition-colors">
          <Bell size={20} />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 min-w-4 h-4 px-1 bg-red-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-white translate-x-1 -translate-y-1">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0 overflow-hidden rounded-2xl shadow-xl">
        <div className="p-4 border-b flex items-center justify-between bg-slate-50/50">
          <h4 className="font-bold text-sm">Notifikasi</h4>
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); markAllAsRead(); }}
            className="text-[10px] font-bold text-blue-600 hover:underline uppercase tracking-wider"
          >
            Tandai semua dibaca
          </button>
        </div>
        <ScrollArea className="h-80">
          {notifications.length > 0 ? (
            notifications.map((notif: any) => (
              <div
                key={notif.id}
                className={cn(
                  "p-4 border-b hover:bg-slate-50 cursor-pointer transition-colors flex gap-3",
                  !notif.is_read && "bg-blue-50/30"
                )}
                onClick={() => {
                  markAsRead(notif.id);
                  const tujuan = tujuanNotifikasi(notif);
                  if (tujuan) navigate(tujuan);
                }}
              >
                <div className={cn(
                  "h-2 w-2 rounded-full mt-2 shrink-0",
                  notif.type === 'success' ? "bg-green-500" : notif.type === 'warning' ? "bg-amber-500" : "bg-blue-500"
                )} />
                <div>
                  <p className="text-sm font-bold text-slate-900 leading-tight mb-1">{notif.title}</p>
                  <p className="text-xs text-slate-500 leading-normal">{notif.message}</p>
                  <p className="text-[10px] text-slate-400 mt-2 font-medium uppercase">
                    {new Date(notif.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-slate-400">
              <p className="text-sm font-medium">Tidak ada notifikasi</p>
            </div>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
