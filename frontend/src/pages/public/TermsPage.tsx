import PublicNavbar from "@/components/layout/PublicNavbar";
import { Scale, ShieldAlert, FileText, CheckCircle } from "lucide-react";
import { motion } from "motion/react";
import Footer from "@/components/layout/Footer";
import logo from "@/assets/logo.png";

export default function TermsPage() {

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
            <Scale size={48} className="mx-auto text-blue-400 mb-4" />
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl mb-4">Syarat & Ketentuan</h1>
            <p className="text-lg text-blue-100 max-w-2xl mx-auto">
              Harap baca syarat dan ketentuan penggunaan layanan Auto Vision di bawah ini dengan saksama.
            </p>
          </motion.div>
        </div>
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500 rounded-full blur-3xl opacity-20 -translate-y-1/2 translate-x-1/3" />
      </section>

      {/* Terms Body */}
      <section className="py-16 flex-1">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 bg-white p-8 md:p-12 rounded-[2rem] border border-slate-100 shadow-sm">
          <div className="prose prose-slate max-w-none space-y-8">
            <div className="pb-4 border-b">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-1">Terakhir Diperbarui</span>
              <p className="text-sm font-bold text-slate-700">18 Juni 2026</p>
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900 mb-3 flex items-center gap-2">
                <FileText className="text-blue-600" size={20} /> 1. Pendahuluan
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Selamat datang di Auto Vision. Dengan mengakses dan menggunakan situs web, aplikasi, dan layanan jasa inspeksi kami, Anda dianggap telah membaca, memahami, dan menyetujui untuk terikat dengan Syarat & Ketentuan ini. Jika Anda tidak menyetujui bagian mana pun dari ketentuan ini, Anda tidak diperkenankan menggunakan layanan kami.
              </p>
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900 mb-3 flex items-center gap-2">
                <CheckCircle className="text-blue-600" size={20} /> 2. Layanan Inspeksi
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-3">
                Auto Vision menyediakan jasa pengecekan kondisi fisik kendaraan bermotor bekas secara independen. Hasil inspeksi kami didasarkan pada pemeriksaan visual pada saat pemeriksaan dilakukan.
              </p>
              <ul className="list-disc pl-6 text-sm text-slate-600 space-y-2">
                <li>Kami melakukan pemeriksaan 50+ titik di lokasi yang telah disetujui.</li>
                <li>Laporan inspeksi yang kami berikan merupakan panduan estimasi kondisi kendaraan dan bukan merupakan garansi/jaminan bahwa kendaraan bebas dari segala kerusakan di masa mendatang.</li>
                <li>Inspektur kami berhak menolak melakukan pengecekan jika kondisi lapangan membahayakan keselamatan atau jika kendaraan berada di lokasi yang tidak memungkinkan pemeriksaan dilakukan secara aman.</li>
              </ul>
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900 mb-3 flex items-center gap-2">
                <ShieldAlert className="text-blue-600" size={20} /> 3. Pembayaran & Pembatalan
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-3">
                Seluruh pemesanan wajib dibayar lunas paling lambat 2 jam setelah pemesanan dibuat agar inspektur kami dapat ditugaskan secara resmi. Pemesanan yang belum dibayar sampai batas tersebut dibatalkan otomatis tanpa biaya.
              </p>
              <ul className="list-disc pl-6 text-sm text-slate-600 space-y-2">
                <li>Pembayaran yang sah dilakukan melalui payment gateway terintegrasi di platform kami.</li>
                <li>Pembatalan booking oleh customer paling lambat 24 jam sebelum jadwal inspeksi mendapat pengembalian dana 95%, dipotong biaya administrasi 5% untuk biaya payment gateway dan transfer.</li>
                <li>Pembatalan booking oleh customer yang dilakukan kurang dari 24 jam sebelum jadwal inspeksi tidak dapat di-refund.</li>
                <li>Pembatalan oleh pihak AutoVision mendapat pengembalian dana penuh (100%).</li>
                <li>Bila hingga 3 jam sebelum jadwal belum ada inspektor yang menerima tugas, booking dijadwalkan ulang. Customer dapat menyetujui jadwal baru atau membatalkan booking dengan pengembalian dana penuh (100%).</li>
                <li>Reschedule jadwal dapat diajukan secara gratis maksimal 1 kali dengan pemberitahuan minimal 24 jam sebelumnya.</li>
              </ul>
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900 mb-3 flex items-center gap-2">
                <FileText className="text-blue-600" size={20} /> 4. Batasan Tanggung Jawab
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Auto Vision tidak bertanggung jawab atas kerugian finansial, kerusakan fisik, atau sengketa hukum yang terjadi setelah Anda membeli kendaraan yang telah kami inspeksi. Keputusan akhir pembelian kendaraan sepenuhnya merupakan tanggung jawab pribadi Anda sebagai pembeli. Laporan kami bersifat objektif pada tanggal dan waktu inspeksi dilakukan.
              </p>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
