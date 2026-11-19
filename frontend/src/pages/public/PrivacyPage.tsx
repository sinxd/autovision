import PublicNavbar from "@/components/layout/PublicNavbar";
import { Shield, Eye, Lock, Database } from "lucide-react";
import { motion } from "motion/react";
import Footer from "@/components/layout/Footer";
import logo from "@/assets/logo.png";

export default function PrivacyPage() {

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {/* Navbar */}
      <PublicNavbar />

      {/* Hero Section */}
      <section className="bg-[#060F24] bg-[radial-gradient(120%_120%_at_15%_0%,#1E3A8A_0%,#0B1B3B_55%,#060F24_100%)] text-white py-16 text-center relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Shield size={48} className="mx-auto text-blue-400 mb-4" />
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl mb-4">Kebijakan Privasi</h1>
            <p className="text-lg text-blue-100 max-w-2xl mx-auto">
              Perlindungan data pribadi Anda adalah prioritas utama kami di Auto Vision.
            </p>
          </motion.div>
        </div>
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500 rounded-full blur-3xl opacity-20 -translate-y-1/2 translate-x-1/3" />
      </section>

      {/* Privacy Body */}
      <section className="py-16 flex-1">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 bg-white p-8 md:p-12 rounded-[2rem] border border-slate-100 shadow-sm">
          <div className="prose prose-slate max-w-none space-y-8">
            <div className="pb-4 border-b">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-1">Terakhir Diperbarui</span>
              <p className="text-sm font-bold text-slate-700">18 Juni 2026</p>
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900 mb-3 flex items-center gap-2">
                <Database className="text-blue-600" size={20} /> 1. Informasi Yang Kami Kumpulkan
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-3">
                Kami mengumpulkan informasi pribadi yang Anda berikan secara sukarela saat mendaftar akun dan menggunakan layanan kami. Informasi ini mencakup:
              </p>
              <ul className="list-disc pl-6 text-sm text-slate-600 space-y-2">
                <li>Nama lengkap, alamat email, nomor telepon, dan lokasi kota Anda.</li>
                <li>Detail kendaraan yang akan diinspeksi (merk, model, tahun, plat nomor, warna).</li>
                <li>Riwayat transaksi pemesanan dan pembayaran.</li>
              </ul>
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900 mb-3 flex items-center gap-2">
                <Eye className="text-blue-600" size={20} /> 2. Penggunaan Informasi
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-3">
                Informasi yang kami kumpulkan digunakan untuk kepentingan berikut:
              </p>
              <ul className="list-disc pl-6 text-sm text-slate-600 space-y-2">
                <li>Memproses dan mengelola pemesanan jadwal inspeksi kendaraan Anda.</li>
                <li>Menugaskan inspektur yang tepat ke lokasi pengecekan.</li>
                <li>Menghubungi Anda terkait status pemesanan, laporan inspeksi, atau penawaran layanan.</li>
                <li>Memverifikasi transaksi pembayaran secara aman menggunakan partner payment gateway kami (Midtrans).</li>
              </ul>
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900 mb-3 flex items-center gap-2">
                <Lock className="text-blue-600" size={20} /> 3. Keamanan Data
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Kami menerapkan langkah-langkah keamanan teknis dan organisasi yang ketat untuk melindungi data pribadi Anda dari akses yang tidak sah, pengungkapan, perubahan, atau penghancuran. Kata sandi akun Anda dienkripsi secara aman di server kami. Kami tidak pernah menjual atau membagikan informasi pribadi Anda kepada pihak ketiga untuk kepentingan pemasaran mereka tanpa izin tertulis dari Anda.
              </p>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
