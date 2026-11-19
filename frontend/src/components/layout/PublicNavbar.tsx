import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Menu, X, ChevronDown } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import logo from "@/assets/logo.png";

// Menu dikelompokkan agar navigasi tetap ringkas meski halaman bertambah.
// Item tanpa "children" adalah tautan langsung.
type NavItem = {
  label: string;
  to?: string;
  children?: { to: string; label: string; desc: string }[];
};

const NAV_ITEMS: NavItem[] = [
  { label: "Beranda", to: "/" },
  {
    label: "Layanan",
    children: [
      { to: "/paket", label: "Paket Inspeksi", desc: "Pilihan paket dan harga per jenis kendaraan" },
      { to: "/cara-kerja", label: "Cara Kerja", desc: "Alur pemesanan hingga laporan diterbitkan" },
    ],
  },
  {
    label: "Informasi",
    children: [
      { to: "/faq", label: "FAQ", desc: "Pertanyaan yang sering diajukan" },
      { to: "/kontak", label: "Kontak", desc: "Hubungi tim AutoVision" },
      { to: "/mitra", label: "Gabung Mitra", desc: "Peluang bergabung sebagai inspektor" },
    ],
  },
];

// Seluruh tautan dalam bentuk datar, dipakai oleh menu layar kecil.
const SEMUA_TAUTAN = NAV_ITEMS.flatMap((i) =>
  i.children ? i.children.map((c) => ({ to: c.to, label: c.label })) : [{ to: i.to!, label: i.label }]
);

export default function PublicNavbar() {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuTerbuka, setMenuTerbuka] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  // Bayangan halus saat halaman digulir
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const dashboardPath =
    user?.role === "admin" ? "/admin/dashboard" :
    user?.role === "inspector" ? "/inspector/dashboard" : "/customer/dashboard";

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  return (
    <nav
      className={`sticky top-0 z-50 bg-white/80 backdrop-blur-md transition-shadow ${
        scrolled ? "shadow-[0_4px_24px_-12px_rgba(15,23,42,0.25)] border-b border-transparent" : "border-b border-slate-200/80"
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center">
            <img src={logo} alt="AutoVision" className="h-10 w-auto object-contain" />
          </Link>

          {/* Desktop links — dikelompokkan agar ringkas */}
          <div className="hidden items-center gap-7 md:flex">
            {NAV_ITEMS.map((item) => {
              // Tautan langsung
              if (!item.children) {
                const active = isActive(item.to!);
                return (
                  <Link
                    key={item.to}
                    to={item.to!}
                    className={`group relative py-1.5 text-sm font-semibold transition-colors ${
                      active ? "text-blue-600" : "text-slate-600 hover:text-blue-600"
                    }`}
                  >
                    {item.label}
                    <span
                      className={`absolute -bottom-0.5 left-0 h-0.5 rounded-full bg-blue-600 transition-all duration-300 ${
                        active ? "w-full" : "w-0 group-hover:w-full"
                      }`}
                    />
                  </Link>
                );
              }

              // Kelompok dengan submenu. Dibuka saat kursor berada di area
              // pemicu maupun panelnya, sehingga tidak menutup saat kursor
              // bergerak turun ke daftar.
              const adaYangAktif = item.children.some((c) => isActive(c.to));
              const terbuka = menuTerbuka === item.label;
              return (
                <div
                  key={item.label}
                  className="relative"
                  onMouseEnter={() => setMenuTerbuka(item.label)}
                  onMouseLeave={() => setMenuTerbuka(null)}
                >
                  <button
                    type="button"
                    aria-expanded={terbuka}
                    onClick={() => setMenuTerbuka(terbuka ? null : item.label)}
                    className={`group relative flex items-center gap-1 py-1.5 text-sm font-semibold transition-colors ${
                      adaYangAktif || terbuka ? "text-blue-600" : "text-slate-600 hover:text-blue-600"
                    }`}
                  >
                    {item.label}
                    <ChevronDown
                      size={15}
                      className={`transition-transform duration-200 ${terbuka ? "rotate-180" : ""}`}
                    />
                    <span
                      className={`absolute -bottom-0.5 left-0 h-0.5 rounded-full bg-blue-600 transition-all duration-300 ${
                        adaYangAktif ? "w-full" : "w-0 group-hover:w-full"
                      }`}
                    />
                  </button>

                  {terbuka && (
                    <div className="absolute left-1/2 top-full z-50 w-72 -translate-x-1/2 pt-3">
                      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white p-2 shadow-xl shadow-slate-900/5">
                        {item.children.map((c) => {
                          const aktif = isActive(c.to);
                          return (
                            <Link
                              key={c.to}
                              to={c.to}
                              onClick={() => setMenuTerbuka(null)}
                              className={`block rounded-xl px-3 py-2.5 transition-colors ${
                                aktif ? "bg-blue-50" : "hover:bg-slate-50"
                              }`}
                            >
                              <span className={`block text-sm font-bold ${aktif ? "text-blue-600" : "text-slate-800"}`}>
                                {c.label}
                              </span>
                              <span className="mt-0.5 block text-xs leading-snug text-slate-500">{c.desc}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right actions */}
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <Link to={dashboardPath} className="flex items-center gap-2 group" title="Buka dashboard">
                <span className="hidden lg:block text-sm font-semibold text-slate-700 group-hover:text-blue-600 transition-colors">{user.name?.split(' ')[0]}</span>
                <Avatar className="h-9 w-9 border-2 border-blue-100 group-hover:border-blue-300 transition-colors">
                  <AvatarImage src={user.avatar || undefined} />
                  <AvatarFallback className="bg-gradient-to-br from-blue-600 to-blue-700 text-white text-sm font-bold">
                    {user.name?.charAt(0)?.toUpperCase() || 'U'}
                  </AvatarFallback>
                </Avatar>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" className="font-semibold text-slate-600 hover:text-blue-600">Masuk</Button>
                </Link>
                <Link to="/register">
                  <Button className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 font-semibold shadow-md shadow-blue-600/20 hover:from-blue-700 hover:to-blue-800">
                    Daftar
                  </Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile toggle */}
          <button
            className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 md:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Buka menu"
          >
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="space-y-1 border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          {SEMUA_TAUTAN.map((link) => {
            const active = isActive(link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className={`block rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                  active ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <div className="flex flex-col gap-2 border-t border-slate-200 pt-3">
            {user ? (
              <Link to={dashboardPath} onClick={() => setMobileOpen(false)} className="flex items-center gap-3 w-full p-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors">
                <Avatar className="h-10 w-10 border-2 border-blue-100">
                  <AvatarImage src={user.avatar || undefined} />
                  <AvatarFallback className="bg-gradient-to-br from-blue-600 to-blue-700 text-white font-bold">
                    {user.name?.charAt(0)?.toUpperCase() || 'U'}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-slate-800">{user.name}</span>
                  <span className="text-xs text-slate-400">Buka dashboard</span>
                </div>
              </Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="ghost" className="w-full font-semibold">Masuk</Button>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 font-semibold hover:from-blue-700 hover:to-blue-800">Daftar</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
