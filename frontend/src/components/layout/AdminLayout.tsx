import { useState, ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import logo from "../../assets/logo.png";
import logoPutih from "../../assets/logo-putih.png";
import NotificationBell from "@/components/shared/NotificationBell";
import { 
  LayoutDashboard, Users, Car, MapPin, 
  BookOpen, BarChart3, MessageSquare, User, 
  LogOut, Menu, X, ChevronRight, Settings2, Palette, Mail, Wrench, Image as ImageIcon, Wallet, Banknote
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuGroup,
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";

const sidebarItems = [
  { icon: LayoutDashboard, label: "Beranda", href: "/admin/dashboard" },
  { icon: Users, label: "Manajemen User", href: "/admin/users" },
  { icon: Car, label: "Manajemen Kendaraan", href: "/admin/cars" },
  { icon: MapPin, label: "Manajemen Kota", href: "/admin/cities" },
  { icon: Wrench, label: "Manajemen Bengkel", href: "/admin/workshops" },
  { icon: ImageIcon, label: "Diagram Bodi", href: "/admin/diagram" },
  { icon: BookOpen, label: "Booking", href: "/admin/bookings" },
  { icon: Wallet, label: "Klaim & Fee", href: "/admin/claims" },
  { icon: Banknote, label: "Refund", href: "/admin/refunds" },
  { icon: BarChart3, label: "Pembukuan", href: "/admin/report" },
  { icon: MessageSquare, label: "Chat", href: "/admin/chat" },
  { icon: Mail, label: "Pesan Masuk", href: "/admin/contacts" },
  { icon: User, label: "Profil", href: "/admin/profile" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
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
      <aside className="hidden lg:flex flex-col w-64 bg-[#060F24] bg-[radial-gradient(130%_130%_at_0%_0%,#1E3A8A_0%,#0B1B3B_55%,#060F24_100%)] text-white sticky top-0 h-screen">
        <div className="px-8 py-6 flex justify-center border-b border-slate-800/50 mb-2 shrink-0">
          <img src={logoPutih} alt="AutoVision" className="h-10 w-auto" />
        </div>

        {/* Scrollbar dibuat tipis & gelap (kelas sidebar-scroll) agar tidak tampil sebagai scrollbar putih bawaan */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto sidebar-scroll">
          {sidebarItems.map((item) => {
            const isActive = location.pathname === item.href || location.pathname.startsWith(item.href + '/');
            return (
              <Link 
                key={item.href} 
                to={item.href}
                className={cn(
                  "flex items-center justify-between px-3 py-2.5 rounded-xl transition-all duration-200 group",
                  isActive 
                    ? "bg-blue-600 text-white shadow-lg shadow-blue-900/20" 
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <item.icon size={20} className="shrink-0" />
                  <span className="font-medium whitespace-nowrap truncate">{item.label}</span>
                </div>
                {isActive && <ChevronRight size={16} className="shrink-0" />}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 shrink-0">
          <Button 
            variant="ghost" 
            className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-500/10 px-4"
            onClick={handleLogout}
          >
            <LogOut size={20} className="mr-3" />
            <span className="font-medium">Logout Admin</span>
          </Button>
        </div>
      </aside>

      {/* Sidebar - Mobile */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={cn(
        "fixed inset-y-0 left-0 w-72 bg-[#060F24] bg-[radial-gradient(130%_130%_at_0%_0%,#1E3A8A_0%,#0B1B3B_55%,#060F24_100%)] text-white z-50 transition-transform duration-300 transform lg:hidden flex flex-col",
        sidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 flex justify-between items-center border-b border-slate-800/50 mb-4">
          <img src={logoPutih} alt="AutoVision" className="h-8 w-auto" />
          <button onClick={() => setSidebarOpen(false)} className="p-2 hover:bg-slate-800 rounded-lg">
            <X size={24} />
          </button>
        </div>
        
        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto sidebar-scroll">
          {sidebarItems.map((item) => {
            const isActive = location.pathname === item.href || location.pathname.startsWith(item.href + '/');
            return (
                <Link 
                  key={item.href} 
                  to={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-xl",
                    isActive ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  )}
                >
                  <item.icon size={20} />
                  <span className="font-medium">{item.label}</span>
                </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
           <Button 
            variant="ghost" 
            className="w-full justify-start text-red-400"
            onClick={handleLogout}
          >
            <LogOut size={20} className="mr-3" />
            <span className="font-medium">Logout</span>
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Navbar */}
        <header className="h-16 bg-white border-b flex items-center justify-between px-4 lg:px-8 shrink-0">
          <div className="flex items-center gap-4">
            <button 
              className="lg:hidden p-2 hover:bg-slate-100 rounded-lg"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={24} />
            </button>
            <h2 className="font-semibold text-slate-800 hidden sm:block">
              {sidebarItems.find(item => item.href === location.pathname || location.pathname.startsWith(item.href + '/'))?.label || "Panel Admin"}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="flex items-center gap-3 cursor-pointer p-1 pl-3 bg-slate-100/50 hover:bg-slate-100 rounded-full transition-colors outline-none text-left">
                    <div className="text-right hidden sm:block">
                        <p className="text-sm font-semibold text-slate-900 leading-none">{user?.name}</p>
                        <p className="text-[10px] font-medium text-slate-500 uppercase tracking-widest mt-0.5">{user?.role}</p>
                    </div>
                    <Avatar className="h-8 w-8 border border-white">
                        <AvatarImage src={user?.avatar} />
                        <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
                    </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Akun Saya</DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/admin/profile")}>Profil & Keamanan</DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/admin/activity-log")}>Log Aktivitas</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-red-600" onClick={handleLogout}>Logout</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Content */}
        {/* relative: elemen absolute di dalam halaman (mis. teks sr-only) ikut tergulir di sini,
            tidak memanjangkan halaman browser dan menyisakan area putih di bawah */}
        <main data-gulir-utama className="relative flex-1 overflow-y-auto p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
