import { Link, useLocation, useNavigate } from "react-router-dom";
import { ReactNode, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import {
    Car, Bell, LogOut, User,
    LayoutDashboard, BookOpen, MessageSquare, GitCompare,
    Settings, ChevronDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatTanggal } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import logo from "@/assets/logo.png";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import Footer from "./Footer";

const navItems = [
    { icon: LayoutDashboard, label: "Beranda", href: "/customer/dashboard" },
    { icon: BookOpen, label: "Booking Saya", href: "/customer/booking" },
    { icon: GitCompare, label: "Bandingkan", href: "/customer/compare" },
    { icon: MessageSquare, label: "Chat", href: "/customer/chat" },
];

export default function CustomerLayout({ children }: { children: ReactNode }) {
    const { user, logout } = useAuth();
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

    // Notifikasi dapat diklik untuk langsung menuju halaman terkait.
    const tujuanNotifikasi = (notif: any): string => {
        const judul = String(notif?.title || "").toLowerCase();
        const bookingId = notif?.booking_id;
        if (judul.includes("pesan")) return "/customer/chat";
        if (judul.includes("laporan") && bookingId) return `/customer/booking/${bookingId}/report`;
        return bookingId ? `/customer/booking/${bookingId}` : "/customer/booking";
    };
    const location = useLocation();
    const halamanChat = location.pathname.startsWith("/customer/chat");

    // Sedang mengetik di kolom teks (keyboard HP terbuka) -> menu bawah disembunyikan.
    const [mengetik, setMengetik] = useState(false);
    useEffect(() => {
        const kolomTeks = (el: EventTarget | null) =>
            el instanceof HTMLTextAreaElement ||
            (el instanceof HTMLInputElement && ["text", "search", "email", "tel", "url", "password", "number"].includes(el.type));
        const masuk = (e: FocusEvent) => setMengetik(kolomTeks(e.target));
        const keluar = () => setMengetik(false);
        document.addEventListener("focusin", masuk);
        document.addEventListener("focusout", keluar);
        return () => {
            document.removeEventListener("focusin", masuk);
            document.removeEventListener("focusout", keluar);
        };
    }, []);
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col">
            {/* Top Navbar */}
            <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-50 px-4 lg:px-8 shrink-0 flex items-center justify-between">
                <div className="flex items-center gap-8">
                    <Link to="/" className="flex items-center">
                        <img src={logo} alt="Auto Vision" className="h-9 w-auto object-contain" />
                    </Link>

                    <nav className="hidden md:flex items-center gap-1">
                        {navItems.map((item) => {
                            const isActive = location.pathname.startsWith(item.href);
                            return (
                                <Link
                                    key={item.href}
                                    to={item.href}
                                    className={cn(
                                        "px-4 py-2 rounded-lg text-sm font-semibold transition-colors",
                                        isActive ? "bg-blue-50 text-blue-600" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                    )}
                                >
                                    {item.label}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                <div className="flex items-center gap-3 sm:gap-4">
                    {/* Notifications */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="relative h-10 w-10 text-slate-500 rounded-full hover:bg-slate-100 transition-colors">
                                <Bell size={20} />
                                {unreadCount > 0 && (
                                    <span className="absolute top-2 right-2 w-4 h-4 bg-red-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-white translate-x-1 -translate-y-1">
                                        {unreadCount}
                                    </span>
                                )}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-80 p-0 overflow-hidden rounded-2xl shadow-xl">
                            <div className="p-4 border-b flex items-center justify-between bg-slate-50/50">
                                <h4 className="font-bold text-sm">Notifikasi</h4>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        markAllAsRead();
                                    }}
                                    className="text-[10px] font-bold text-blue-600 hover:underline uppercase tracking-wider"
                                >
                                    Tandai semua dibaca
                                </button>
                            </div>
                            <ScrollArea className="h-80">
                                {notifications.length > 0 ? (
                                    notifications.map((notif) => (
                                        <div
                                            key={notif.id}
                                            className={cn(
                                                "p-4 border-b hover:bg-slate-50 cursor-pointer transition-colors flex gap-3",
                                                !notif.is_read && "bg-blue-50/30"
                                            )}
                                            onClick={() => {
                                                markAsRead(notif.id);
                                                navigate(tujuanNotifikasi(notif));
                                            }}
                                        >
                                            <div className={cn(
                                                "h-2 w-2 rounded-full mt-2 shrink-0",
                                                notif.type === 'success' ? "bg-green-500" : "bg-blue-500"
                                            )} />
                                            <div>
                                                <p className="text-sm font-bold text-slate-900 leading-tight mb-1">{notif.title}</p>
                                                <p className="text-xs text-slate-500 leading-normal">{notif.message}</p>
                                                <p className="text-[10px] text-slate-400 mt-2 font-medium uppercase">
                                                    {formatTanggal(notif.created_at)}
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

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button type="button" className="flex items-center gap-2 cursor-pointer group p-1 pr-3 rounded-full hover:bg-slate-100 transition-all border border-transparent hover:border-slate-200 outline-none">
                                <Avatar className="h-8 w-8 ring-2 ring-white shadow-sm">
                                    <AvatarImage src={user?.avatar} />
                                    <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <ChevronDown size={14} className="text-slate-400 group-hover:text-slate-600" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-xl shadow-xl mt-1">
                            <DropdownMenuGroup>
                                <DropdownMenuLabel className="flex flex-col">
                                    <span className="font-bold text-slate-900">{user?.name}</span>
                                    <span className="text-[10px] font-medium text-slate-500 uppercase tracking-widest">{user?.email}</span>
                                </DropdownMenuLabel>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="cursor-pointer py-2.5 rounded-lg" onClick={() => navigate("/customer/profile")}>
                                <User size={18} className="mr-3 text-slate-400" /> Profil Saya
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="cursor-pointer py-2.5 rounded-lg text-red-600 focus:text-red-600 focus:bg-red-50" onClick={handleLogout}>
                                <LogOut size={18} className="mr-3" /> Logout
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </header>

            {/* Main Content Area */}
            <main className={cn("flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full md:min-h-[calc(100vh-64px)]",
                !halamanChat && "min-h-[calc(100vh-64px)]")}>
                {children}
            </main>

            {/* Di HP, halaman chat tampil penuh seperti aplikasi chat (tanpa footer) */}
            <div className={halamanChat ? "hidden md:block" : undefined}>
                <Footer />
            </div>

            {/* Mobile Nav (disembunyikan selama mengetik agar ruang di atas keyboard lebih lega) */}
            <nav className={cn("md:hidden h-16 bg-white border-t shrink-0 flex items-center justify-around px-4 sticky bottom-0 z-50",
                mengetik && "hidden")}>
                {navItems.map((item) => {
                    const isActive = location.pathname.startsWith(item.href);
                    return (
                        <Link
                            key={item.href}
                            to={item.href}
                            className={cn(
                                "flex flex-col items-center gap-1",
                                isActive ? "text-blue-600" : "text-slate-400"
                            )}
                        >
                            <item.icon size={20} />
                            <span className="text-[9px] font-medium">{item.label}</span>
                        </Link>
                    );
                })}
            </nav>
        </div>
    );
}
