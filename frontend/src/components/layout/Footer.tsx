import { Instagram, Facebook, MessageCircle } from "lucide-react";
import logo from "@/assets/logo.png";
import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer
      className="relative mt-auto overflow-hidden py-20 text-white"
      style={{ background: "radial-gradient(120% 120% at 85% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)" }}
    >
      {/* grid blueprint + cahaya */}
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
          backgroundSize: "46px 46px",
        }}
      />
      <div className="pointer-events-none absolute -top-24 right-1/4 h-80 w-80 rounded-full bg-sky-400/10 blur-3xl" />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-16 grid grid-cols-1 gap-12 md:grid-cols-4">
          <div className="col-span-1 md:col-span-2">
            <div className="mb-6 flex items-center gap-3">
              <div className="rounded-2xl bg-white p-3">
                <img src={logo} alt="AutoVision" className="h-10 w-auto" />
              </div>
            </div>
            <p className="mb-8 max-w-sm leading-relaxed text-blue-100/70">
              Layanan inspeksi mobil &amp; motor bekas independen di Indonesia. Kepastian dan
              ketenangan dalam setiap keputusan pembelian kendaraan Anda.
            </p>
            <div className="flex gap-4">
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="rounded-xl bg-white/10 p-3 text-white ring-1 ring-white/10 transition-all hover:bg-blue-600 hover:ring-blue-600"><Instagram size={20} /></a>
              <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="rounded-xl bg-white/10 p-3 text-white ring-1 ring-white/10 transition-all hover:bg-blue-600 hover:ring-blue-600"><Facebook size={20} /></a>
              <a href="https://wa.me/6281234567890" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="rounded-xl bg-white/10 p-3 text-white ring-1 ring-white/10 transition-all hover:bg-blue-600 hover:ring-blue-600"><MessageCircle size={20} /></a>
            </div>
          </div>

          <div>
            <h4 className="mb-6 text-xs font-black uppercase tracking-widest text-sky-300">Menu Utama</h4>
            <ul className="space-y-4 text-sm text-blue-100/70">
              <li><Link to="/" className="transition-colors hover:text-white">Beranda</Link></li>
              <li><Link to="/cara-kerja" className="transition-colors hover:text-white">Cara Kerja</Link></li>
              <li><Link to="/paket" className="transition-colors hover:text-white">Paket Inspeksi</Link></li>
              <li><Link to="/kontak" className="transition-colors hover:text-white">Kontak Kami</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-6 text-xs font-black uppercase tracking-widest text-sky-300">Bantuan</h4>
            <ul className="space-y-4 text-sm text-blue-100/70">
              <li><Link to="/faq" className="transition-colors hover:text-white">FAQ</Link></li>
              <li><Link to="/terms" className="transition-colors hover:text-white">Syarat &amp; Ketentuan</Link></li>
              <li><Link to="/privacy" className="transition-colors hover:text-white">Kebijakan Privasi</Link></li>
              <li><Link to="/mitra" className="transition-colors hover:text-white">Mitra Inspektor</Link></li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 md:flex-row">
          <div className="text-xs text-blue-200/50">
            © {new Date().getFullYear()} AutoVision Indonesia. Hak Cipta Dilindungi.
          </div>
          <div className="flex gap-8 text-xs text-blue-200/50">
            <span>Proudly made in Indonesia 🇮🇩</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
