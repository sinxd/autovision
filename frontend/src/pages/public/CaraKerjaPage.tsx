import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Clock, Shield, CheckCircle, ArrowRight, Car, Wrench, FileText, FileCheck } from "lucide-react";
import Footer from "@/components/layout/Footer";
import PublicNavbar from "@/components/layout/PublicNavbar";

const STEPS = [
  { step: "01", title: "Booking Online", desc: "Isi form pemesanan dengan memilih merk mobil, lokasi, dan jadwal inspeksi minimal 1-2 hari sebelumnya melalui dashboard kami.", icon: Clock },
  { step: "02", title: "Proses Inspeksi", desc: "Inspektor profesional kami datang ke lokasi mobil sesuai jadwal dan melakukan pengecekan menyeluruh pada 50+ titik komponen.", icon: Shield },
  { step: "03", title: "Terima Laporan", desc: "Laporan digital mendetail dikirim paling lambat 24 jam setelah inspeksi selesai, lengkap dengan skor dan rekomendasi harga.", icon: CheckCircle },
];

const INSPECTION_AREAS = [
  { title: "Eksterior", desc: "Pemeriksaan setiap panel eksterior dan indikasi tabrakan besar pada rangka kendaraan.", icon: Car },
  { title: "Interior", desc: "Inspeksi seluruh komponen interior termasuk trim, fitur, dan indikasi terendam banjir.", icon: FileText },
  { title: "Mesin & Transmisi", desc: "Memastikan kondisi sistem mekanis mobil seperti mesin, transmisi, dan sistem rem.", icon: Wrench },
  { title: "Surat & Dokumen", desc: "Pengecekan kelengkapan surat dan mencocokkan dengan fisik kendaraan.", icon: FileCheck },
];

export default function CaraKerjaPage() {
  return (
    <div className="flex flex-col min-h-screen">
      <PublicNavbar />

      {/* Header (navy) */}
      <section
        className="relative overflow-hidden py-24 text-white"
        style={{ background: "radial-gradient(120% 120% at 15% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)" }}
      >
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "46px 46px" }} />
        <div className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl" />
        <div className="relative z-10 mx-auto max-w-4xl px-4 text-center">
          <p className="mb-3 text-xs font-black uppercase tracking-[0.35em] text-sky-300">Cara Kerja</p>
          <h1 className="mb-6 text-4xl font-black tracking-tight md:text-5xl">Bagaimana Kami Bekerja?</h1>
          <p className="text-lg leading-relaxed text-blue-100/80">
            Hanya dalam 3 langkah mudah, Anda mendapatkan kepastian kondisi mobil &amp; motor impian Anda.
          </p>
        </div>
      </section>

      {/* Steps */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
            {STEPS.map((item, idx) => (
              <div key={idx} className="relative p-8 rounded-2xl border border-slate-100 hover:shadow-xl transition-all duration-300">
                <div className="text-6xl font-black text-slate-50 absolute -top-4 -right-2 z-0 leading-none select-none">{item.step}</div>
                <div className="bg-blue-100 text-blue-600 w-14 h-14 rounded-xl flex items-center justify-center mb-6 relative z-10">
                  <item.icon size={28} />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-3 relative z-10">{item.title}</h3>
                <p className="text-slate-500 leading-relaxed relative z-10">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Inspection areas */}
      <section className="py-24 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <p className="text-blue-600 font-bold text-sm uppercase tracking-widest mb-2">Standar Nasional</p>
            <h2 className="text-3xl font-bold text-slate-900 mb-4">50+ Titik Inspeksi yang Kami Periksa</h2>
            <p className="text-slate-500 max-w-2xl mx-auto">Setiap kendaraan diperiksa secara menyeluruh mencakup empat area utama berikut.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {INSPECTION_AREAS.map((area) => (
              <div key={area.title} className="bg-white p-8 rounded-2xl border border-slate-100 text-center hover:shadow-xl transition-all duration-300">
                <div className="bg-blue-100 text-blue-600 w-14 h-14 rounded-xl flex items-center justify-center mb-6 mx-auto">
                  <area.icon size={28} />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-3">{area.title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{area.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-white">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-black text-slate-900 mb-4">Siap Memulai Inspeksi?</h2>
          <p className="text-slate-500 mb-8">Pilih paket yang sesuai dan jadwalkan inspeksi mobil Anda sekarang.</p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Link to="/paket">
              <Button size="lg" className="bg-blue-600 hover:bg-blue-700 rounded-xl px-8 py-6 h-auto text-lg font-bold">
                Lihat Paket Inspeksi <ArrowRight className="ml-2" size={20} />
              </Button>
            </Link>
            <Link to="/kontak">
              <Button size="lg" variant="outline" className="rounded-xl px-8 py-6 h-auto text-lg font-bold">
                Hubungi Kami
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
