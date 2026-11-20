import PublicNavbar from "@/components/layout/PublicNavbar";
import { Button } from "@/components/ui/button";
import { Users, Shield, Award, Calendar, DollarSign, ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import Footer from "@/components/layout/Footer";
import logo from "@/assets/logo.png";

export default function MitraPage() {

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {/* Navbar */}
      <PublicNavbar />

      {/* Hero Section */}
      <section className="bg-[#060F24] bg-[radial-gradient(120%_120%_at_15%_0%,#1E3A8A_0%,#0B1B3B_55%,#060F24_100%)] text-white py-24 text-center relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Users size={48} className="mx-auto text-blue-400 mb-4" />
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl mb-4">Gabung Sebagai Mitra Inspektur</h1>
            <p className="text-xl text-blue-100 max-w-2xl mx-auto mb-8">
              Bergabunglah dengan jaringan inspektur AutoVision. Terima tugas inspeksi di kota Anda melalui aplikasi, dan dapatkan penghasilan untuk setiap kendaraan yang Anda periksa.
            </p>
            <a 
              href="https://wa.me/6289679382029?text=Halo%20Auto%20Vision,%20saya%20tertarik%20untuk%20bergabung%20sebagai%20mitra%20inspektur%20Auto%20Vision."
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button size="lg" className="bg-blue-600 hover:bg-blue-700 font-bold px-8 py-6 h-auto text-lg rounded-2xl shadow-lg shadow-blue-500/20">
                Hubungi Auto Vision <ArrowRight size={20} className="ml-2 animate-pulse" />
              </Button>
            </a>
          </motion.div>
        </div>
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500 rounded-full blur-3xl opacity-20 -translate-y-1/2 translate-x-1/3" />
      </section>

      {/* Benefits */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-slate-900 mb-4">Mengapa Menjadi Mitra Auto Vision?</h2>
            <p className="text-slate-500 max-w-2xl mx-auto">Kami menawarkan berbagai kemudahan dan keuntungan bagi perkembangan karier otomotif Anda.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-[2rem] border border-slate-100 bg-slate-50/50 hover:shadow-xl transition-all duration-300">
              <div className="bg-blue-100 text-blue-600 w-14 h-14 rounded-2xl flex items-center justify-center mb-6">
                <DollarSign size={28} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-3">Penghasilan Kompetitif</h3>
              <p className="text-slate-500 text-sm leading-relaxed">
                Penghasilan dihitung per unit kendaraan yang selesai diinspeksi dan tercatat pada saldo Anda. Pencairan dapat diajukan kapan saja melalui aplikasi.
              </p>
            </div>

            <div className="p-8 rounded-[2rem] border border-slate-100 bg-slate-50/50 hover:shadow-xl transition-all duration-300">
              <div className="bg-blue-100 text-blue-600 w-14 h-14 rounded-2xl flex items-center justify-center mb-6">
                <Calendar size={28} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-3">Tugas Dapat Diterima atau Ditolak</h3>
              <p className="text-slate-500 text-sm leading-relaxed">
                Setiap penugasan dikirim ke aplikasi Anda dan dapat diterima atau ditolak sesuai kesediaan. Sistem juga membatasi jumlah tugas per hari serta memberi jeda antar inspeksi agar beban kerja tetap wajar.
              </p>
            </div>

            <div className="p-8 rounded-[2rem] border border-slate-100 bg-slate-50/50 hover:shadow-xl transition-all duration-300">
              <div className="bg-blue-100 text-blue-600 w-14 h-14 rounded-2xl flex items-center justify-center mb-6">
                <Award size={28} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-3">Dukungan Sistem Digital</h3>
              <p className="text-slate-500 text-sm leading-relaxed">
                Nikmati kemudahan mengisi formulir checklist inspeksi otomotif melalui aplikasi digital kami yang responsif dan canggih.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Requirements */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white p-8 md:p-12 rounded-[2.5rem] border border-slate-100 shadow-sm">
            <h2 className="text-2xl font-black text-slate-900 mb-6 text-center">Persyaratan Pendaftaran</h2>
            <div className="space-y-4 text-slate-600 text-sm leading-relaxed">
              <div className="flex items-start gap-3">
                <div className="bg-green-100 text-green-600 p-1.5 rounded-full shrink-0 mt-0.5">
                  <Shield size={12} />
                </div>
                <p>Memiliki pengalaman minimal 2 tahun di bidang mekanik kendaraan (mobil atau motor).</p>
              </div>
              <div className="flex items-start gap-3">
                <div className="bg-green-100 text-green-600 p-1.5 rounded-full shrink-0 mt-0.5">
                  <Shield size={12} />
                </div>
                <p>Memiliki pengetahuan mendalam mengenai mesin, transmisi, kelistrikan, dan struktur rangka bodi kendaraan.</p>
              </div>
              <div className="flex items-start gap-3">
                <div className="bg-green-100 text-green-600 p-1.5 rounded-full shrink-0 mt-0.5">
                  <Shield size={12} />
                </div>
                <p>Memiliki smartphone Android atau iOS dengan kamera yang baik untuk mengisi formulir laporan digital.</p>
              </div>
              <div className="flex items-start gap-3">
                <div className="bg-green-100 text-green-600 p-1.5 rounded-full shrink-0 mt-0.5">
                  <Shield size={12} />
                </div>
                <p>Memiliki peralatan dasar inspeksi (misalnya coating depth gauge, OBD scanner, dongkrak mini, senter) adalah nilai tambah.</p>
              </div>
              <div className="flex items-start gap-3">
                <div className="bg-green-100 text-green-600 p-1.5 rounded-full shrink-0 mt-0.5">
                  <Shield size={12} />
                </div>
                <p>Mampu berkomunikasi dengan baik, jujur, sopan, dan menjaga netralitas saat bertugas di lokasi.</p>
              </div>
            </div>
            <div className="mt-10 text-center">
              <a 
                href="https://wa.me/6289679382029?text=Halo%20Auto%20Vision,%20saya%20tertarik%20untuk%20bergabung%20sebagai%20mitra%20inspektur%20Auto%20Vision."
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button className="bg-blue-600 hover:bg-blue-700 py-6 px-8 h-auto rounded-xl font-bold">Hubungi Auto Vision</Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
