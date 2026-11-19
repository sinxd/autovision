import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CheckCircle, Shield, Clock, ArrowRight, Search, FileText, Award } from "lucide-react";
import { motion } from "motion/react";
import Footer from "@/components/layout/Footer";
import PublicNavbar from "@/components/layout/PublicNavbar";
import { useAuth } from "@/context/AuthContext";
import heroImage from "@/assets/hero-mechanic.jpg";

export default function LandingPage() {
  const { user } = useAuth();

  const bookingPath =
    !user ? "/login" :
    user.role === "admin" ? "/admin/dashboard" :
    user.role === "inspector" ? "/inspector/dashboard" : "/customer/booking/new";

  return (
    <div className="flex flex-col min-h-screen">
      <PublicNavbar />

      {/* ================= Hero (foto mekanik + navy + blueprint) ================= */}
      <section
        className="relative overflow-hidden text-white"
        style={{ background: "#060F24" }}
      >
        {/* Foto latar. Ditempatkan sebagai <img> (bukan background-image) agar
            browser memuatnya lebih awal dan bisa diberi fetchPriority. */}
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        {/* Dua lapis peredup: gradien horizontal menjaga teks tetap terbaca di
            sisi kiri, gradien vertikal menyatukan hero dengan section putih
            di bawahnya. Tanpa ini, judul putih hilang di area foto yang terang. */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(6,15,36,0.94) 0%, rgba(6,15,36,0.86) 38%, rgba(11,27,59,0.55) 70%, rgba(11,27,59,0.35) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(180deg, rgba(6,15,36,0.55) 0%, transparent 35%, rgba(6,15,36,0.75) 100%)" }}
        />
        {/* grid blueprint */}
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
            backgroundSize: "46px 46px",
          }}
        />
        <div className="pointer-events-none absolute bottom-0 -left-24 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
          <div className="max-w-3xl">
            <motion.p
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
              className="mb-5 text-xs font-black uppercase tracking-[0.35em] text-sky-300"
            >
              Inspeksi Kendaraan Independen
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.05 }}
              className="text-4xl font-black leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl"
            >
              Beli mobil &amp; motor bekas,{" "}
              <span className="text-sky-400">tanpa tebak-tebakan.</span>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.12 }}
              className="mt-6 max-w-xl text-lg leading-relaxed text-blue-100/80"
            >
              Laporan kondisi kendaraan yang menyeluruh dan transparan dari inspektor
              berpengalaman — sebelum Anda memutuskan untuk membeli.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.18 }}
              className="mt-10 flex flex-col gap-4 sm:flex-row"
            >
              <Link to={bookingPath}>
                <Button size="lg" className="h-auto rounded-xl bg-blue-600 px-8 py-6 text-lg font-bold shadow-xl shadow-blue-900/40 hover:bg-blue-500">
                  Booking Sekarang <ArrowRight className="ml-2" size={20} />
                </Button>
              </Link>
              <Link to="/paket">
                <Button size="lg" variant="outline" className="h-auto rounded-xl border-white/30 bg-transparent px-8 py-6 text-lg font-semibold text-white hover:bg-white/10">
                  Lihat Paket Inspeksi
                </Button>
              </Link>
            </motion.div>

            {/* chip kepercayaan */}
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.28 }}
              className="mt-12 flex flex-wrap gap-x-8 gap-y-3"
            >
              {[
                { v: "50+", l: "Titik Periksa" },
                { v: "24 Jam", l: "Laporan Terbit" },
                { v: "100%", l: "Independen" },
              ].map((s) => (
                <div key={s.l} className="flex items-baseline gap-2">
                  <span className="text-2xl font-black text-white">{s.v}</span>
                  <span className="text-sm text-blue-200/70">{s.l}</span>
                </div>
              ))}
            </motion.div>
          </div>
        </div>
      </section>

      {/* ================= Mengapa Kami ================= */}
      <section className="bg-white py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-16 text-center">
            <p className="mb-2 text-sm font-bold uppercase tracking-widest text-blue-600">Mengapa Kami</p>
            <h2 className="mb-4 text-3xl font-black tracking-tight text-slate-900">Jasa Inspeksi Paling Tepercaya</h2>
            <p className="mx-auto max-w-2xl text-slate-500">Kami memeriksa setiap detail kendaraan agar Anda membeli dengan tenang.</p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              { title: "50+ Titik Inspeksi", desc: "Mencakup interior, eksterior, mesin, transmisi, serta indikasi banjir dan tabrakan besar.", icon: Search },
              { title: "Laporan Online", desc: "Kondisi kendaraan diketahui dari laporan inspeksi online yang detail dan lengkap.", icon: FileText },
              { title: "Staf Ahli", desc: "Inspektor yang ahli dan berpengalaman dalam memeriksa kendaraan bekas secara teliti.", icon: Award },
            ].map((item, idx) => (
              <div key={idx} className="group rounded-2xl border border-slate-100 p-8 transition-all duration-300 hover:-translate-y-1 hover:border-blue-100 hover:shadow-xl hover:shadow-blue-50">
                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 ring-1 ring-blue-600/10 transition-colors group-hover:bg-blue-600 group-hover:text-white">
                  <item.icon size={26} />
                </div>
                <h3 className="mb-3 text-xl font-bold text-slate-900">{item.title}</h3>
                <p className="leading-relaxed text-slate-500">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= Cara Kerja (3 langkah = urutan nyata) ================= */}
      <section className="bg-slate-50 py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-16 text-center">
            <h2 className="mb-4 text-3xl font-black tracking-tight text-slate-900">3 Langkah Mudah Inspeksi</h2>
            <p className="mx-auto max-w-2xl text-slate-500">Hanya dalam 3 langkah, Anda mendapatkan kepastian kondisi kendaraan impian Anda.</p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              { step: "01", title: "Booking Online", desc: "Pilih merk, lokasi, dan jadwal inspeksi melalui dashboard kami.", icon: Clock },
              { step: "02", title: "Proses Inspeksi", desc: "Inspektor profesional kami melakukan pengecekan 50+ titik di lokasi.", icon: Shield },
              { step: "03", title: "Terima Laporan", desc: "Dapatkan laporan digital mendetail beserta skor dan rekomendasi harga.", icon: CheckCircle },
            ].map((item, idx) => (
              <div key={idx} className="relative overflow-hidden rounded-2xl border border-slate-100 bg-white p-8 transition-all duration-300 hover:shadow-xl">
                <span className="pointer-events-none absolute -right-2 -top-5 select-none text-7xl font-black text-slate-100">{item.step}</span>
                <div className="relative z-10 mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600 ring-1 ring-blue-600/10">
                  <item.icon size={26} />
                </div>
                <h3 className="relative z-10 mb-3 text-xl font-bold text-slate-900">{item.title}</h3>
                <p className="relative z-10 leading-relaxed text-slate-500">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 text-center">
            <Link to="/cara-kerja">
              <Button variant="outline" size="lg" className="rounded-xl">
                Pelajari Selengkapnya <ArrowRight className="ml-2" size={18} />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ================= CTA (navy senada hero) ================= */}
      <section
        className="relative overflow-hidden py-24 text-white"
        style={{ background: "radial-gradient(120% 120% at 85% 0%, #1E3A8A 0%, #0B1B3B 60%, #060F24 100%)" }}
      >
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
            backgroundSize: "46px 46px",
          }}
        />
        <div className="pointer-events-none absolute -top-24 right-1/4 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl" />
        <div className="relative z-10 mx-auto max-w-4xl px-4 text-center">
          <h2 className="mb-6 text-4xl font-black tracking-tight">Siap membeli kendaraan bekas dengan tenang?</h2>
          <p className="mx-auto mb-10 max-w-2xl text-lg text-blue-100/80">
            Jangan beli kucing dalam karung. Pastikan kondisi kendaraan impian Anda bersama AutoVision.
          </p>
          <div className="flex flex-col justify-center gap-4 sm:flex-row">
            <Link to={bookingPath}>
              <Button size="lg" className="h-auto rounded-xl bg-white px-8 py-6 text-lg font-bold text-blue-700 hover:bg-slate-100">
                Booking Inspeksi Sekarang
              </Button>
            </Link>
            <Link to="/kontak">
              <Button size="lg" variant="outline" className="h-auto rounded-xl border-white/30 bg-transparent px-8 py-6 text-lg font-semibold text-white hover:bg-white/10">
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
