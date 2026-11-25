import { useState, ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { 
  LayoutDashboard, BookOpen, MessageSquare, User, 
  LogOut, Menu, X, ChevronRight, Bell, Shield, Wallet
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import logo from "@/assets/logo.png";
import logoPutih from "@/assets/logo-putih.png";
import NotificationBell from "@/components/shared/NotificationBell";

const sidebarItems = [
  { icon: LayoutDashboard, label: "Beranda", href: "/inspector/dashboard" },
  // Formulir inspeksi dibuka dari Booking Saya, jadi menu itu tetap aktif di sana.
  { icon: BookOpen, label: "Booking Saya", href: "/inspector/bookings", also: ["/inspector/inspection"] },
  { icon: Wallet, label: "Saldo Saya", href: "/inspector/wallet" },
  { icon: MessageSquare, label: "Chat", href: "/inspector/chat" },
  { icon: User, label: "Profil", href: "/inspector/profile" },
];

type ItemMenu = (typeof sidebarItems)[number] & { also?: string[] };
const menuAktif = (item: ItemMenu, path: string) =>
  [item.href, ...(item.also || [])].some((p) => path.startsWith(p));

export default function InspectorLayout({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar - Desktop */}
      <aside className="hidden lg:flex flex-col w-72 bg-[#060F24] bg-[radial-gradient(130%_130%_at_0%_0%,#1E3A8A_0%,#0B1B3B_55%,#060F24_100%)] text-white sticky top-0 h-screen overflow-hidden">
        <div className="p-8 pb-10">
          <div className="flex items-center gap-3 mb-10">
            <img src={logoPutih} alt="AutoVision" className="h-10 w-auto" />
          </div>

          <div className="bg-slate-800/50 rounded-2xl p-4 flex items-center gap-4 border border-slate-700/50">
            <Avatar className="h-12 w-12 ring-2 ring-blue-500/50">
                <AvatarImage src={user?.avatar} />
                <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
                <p className="font-bold text-sm truncate">{user?.name}</p>
                <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest mt-0.5">Verified Technician</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-4 space-y-2 overflow-y-auto">
          {sidebarItems.map((item) => {
            const isActive = menuAktif(item, location.pathname);
            return (
              <Link 
                key={item.href} 
                to={item.href}
                className={cn(
                  "flex items-center justify-between px-5 py-4 rounded-2xl transition-all duration-300 group",
                  isActive 
                    ? "bg-blue-600 text-white shadow-xl shadow-blue-900/30 font-bold" 
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                )}
              >
                <div className="flex items-center gap-4">
                  <item.icon size={20} className={isActive ? "text-white" : "text-slate-500 group-hover:text-blue-400 transition-colors"} />
                  <span className="tracking-wide">{item.label}</span>
                </div>
                {isActive && <ChevronRight size={16} />}
              </Link>
            );
          })}
        </nav>

        <div className="p-6">
          <Button 
            variant="ghost" 
            className="w-full justify-start text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-2xl h-12"
            onClick={handleLogout}
          >
            <LogOut size={20} className="mr-3" />
            <span className="font-bold">Logout</span>
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Mobile Header */}
        <header className="h-16 bg-white border-b lg:hidden flex items-center justify-between px-4 shrink-0">
          <button onClick={() => setSidebarOpen(true)} className="p-2 hover:bg-slate-100 rounded-lg">
            <Menu size={24} />
          </button>
          <div className="flex items-center gap-2">
            <img src={logo} alt="Auto Vision" className="h-7 w-auto" />
          </div>
          {/* Lonceng notifikasi juga di HP (sebelumnya hanya di header desktop) */}
          <div className="flex items-center gap-1">
            <NotificationBell />
            <Link to="/inspector/profile" aria-label="Profil">
              <Avatar className="h-8 w-8">
                <AvatarImage src={user?.avatar} />
                <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
              </Avatar>
            </Link>
          </div>
        </header>

        {/* Action Header - Desktop */}
        <header className="hidden lg:flex h-20 items-center justify-between px-10 shrink-0 bg-transparent">
            <div className="flex items-center gap-2 text-slate-400 font-medium">
                <LayoutDashboard size={18} />
                <ChevronRight size={14} />
                {location.pathname.startsWith("/inspector/inspection") ? (
                  <>
                    <Link to="/inspector/bookings" className="hover:text-slate-700">Booking Saya</Link>
                    <ChevronRight size={14} />
                    <span className="text-slate-900 font-bold">Formulir Inspeksi</span>
                  </>
                ) : (
                  <span className="text-slate-900 font-bold">{sidebarItems.find(i => menuAktif(i, location.pathname))?.label || "Beranda"}</span>
                )}
            </div>
            <div className="flex items-center gap-4">
                <NotificationBell />
            </div>
        </header>

        {/* relative: elemen absolute di dalam halaman (mis. teks sr-only) ikut tergulir di sini,
            tidak memanjangkan halaman browser dan menyisakan area putih di bawah */}
        <main data-gulir-utama className="relative flex-1 overflow-y-auto p-4 lg:p-10 pt-0">
          {children}
        </main>
      </div>

      {/* Sidebar - Mobile: backdrop + panel */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={cn(
        "fixed inset-y-0 left-0 w-72 bg-[#060F24] bg-[radial-gradient(130%_130%_at_0%_0%,#1E3A8A_0%,#0B1B3B_55%,#060F24_100%)] text-white z-[60] transition-transform duration-300 transform lg:hidden flex flex-col",
        sidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 pb-8">
          <div className="flex items-center justify-between mb-8">
            <img src={logoPutih} alt="AutoVision" className="h-9 w-auto" />
            <button onClick={() => setSidebarOpen(false)} className="p-2 hover:bg-slate-800 rounded-lg">
              <X size={20} />
            </button>
          </div>

          <div className="bg-slate-800/50 rounded-2xl p-4 flex items-center gap-4 border border-slate-700/50">
            <Avatar className="h-12 w-12 ring-2 ring-blue-500/50">
              <AvatarImage src={user?.avatar} />
              <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm truncate">{user?.name}</p>
              <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest mt-0.5">Verified Technician</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-4 space-y-2 overflow-y-auto">
          {sidebarItems.map((item) => {
            const isActive = menuAktif(item, location.pathname);
            return (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center justify-between px-5 py-4 rounded-2xl transition-all duration-300 group",
                  isActive
                    ? "bg-blue-600 text-white shadow-xl shadow-blue-900/30 font-bold"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                )}
              >
                <div className="flex items-center gap-4">
                  <item.icon size={20} className={isActive ? "text-white" : "text-slate-500 group-hover:text-blue-400 transition-colors"} />
                  <span className="tracking-wide">{item.label}</span>
                </div>
                {isActive && <ChevronRight size={16} />}
              </Link>
            );
          })}
        </nav>

        <div className="p-6">
          <Button
            variant="ghost"
            className="w-full justify-start text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-2xl h-12"
            onClick={handleLogout}
          >
            <LogOut size={20} className="mr-3" />
            <span className="font-bold">Logout</span>
          </Button>
        </div>
      </aside>
    </div>
  );
}
