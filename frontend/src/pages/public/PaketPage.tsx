import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Check, ArrowRight, Car, Truck, Package, Crown,
  Bike, Gauge, Mountain, Zap, type LucideIcon
} from "lucide-react";
import Footer from "@/components/layout/Footer";
import PublicNavbar from "@/components/layout/PublicNavbar";

type Category = {
  name: string;
  price: string;
  desc: string;
  examples: string;
  icon: LucideIcon;
  popular?: boolean;
};

// Kategori berdasarkan proposal TA AutoVision
const MOBIL: Category[] = [
  {
    name: "Mobil Kecil (City Car) / LCGC",
    price: "Rp 500.000",
    desc: "Mobil berukuran kecil & ramah lingkungan. Fokus pada efisiensi bahan bakar dan kondisi interior.",
    examples: "Toyota Agya, Daihatsu Sigra, Honda Brio",
    icon: Car,
  },
  {
    name: "Sedan",
    price: "Rp 750.000",
    desc: "Fokus pada kenyamanan berkendara, kondisi mesin, dan sistem suspensi untuk perjalanan jarak menengah hingga jauh.",
    examples: "Toyota Altis, Honda Civic",
    icon: Car,
  },
  {
    name: "SUV",
    price: "Rp 800.000",
    desc: "Menawarkan kenyamanan lebih & ketangguhan medan. Pemeriksaan suspensi, mesin, dan fitur kenyamanan.",
    examples: "Toyota Fortuner, Honda CR-V",
    icon: Truck,
    popular: true,
  },
  {
    name: "Mobil Besar (MPV / Van)",
    price: "Rp 1.000.000",
    desc: "Fokus pada kapasitas penumpang & ruang kargo, plus sistem suspensi, rem, interior, dan kelistrikan.",
    examples: "Toyota Innova, Daihatsu Luxio",
    icon: Package,
  },
  {
    name: "Mobil Komersial",
    price: "Rp 1.100.000",
    desc: "Kendaraan angkutan barang & penumpang. Fokus pada kapasitas kargo, daya angkut, mesin, dan suspensi.",
    examples: "Daihatsu GranMax, Toyota Luxio",
    icon: Truck,
  },
  {
    name: "Mobil Premium (Luxury)",
    price: "Rp 1.500.000",
    desc: "Mobil kelas premium dengan performa tinggi, interior mewah, dan sistem kelistrikan canggih.",
    examples: "BMW 5 Series, Mercedes-Benz E-Class, Audi A6",
    icon: Crown,
  },
];

const MOTOR: Category[] = [
  {
    name: "Motor Bebek",
    price: "Rp 200.000",
    desc: "Transportasi harian. Fokus pada efisiensi bahan bakar, keandalan mesin, kelistrikan, dan sistem pembuangan.",
    examples: "Honda Supra, Honda Revo",
    icon: Bike,
  },
  {
    name: "Motor Matic",
    price: "Rp 300.000",
    desc: "Populer di perkotaan. Fokus pada kenyamanan & sistem transmisi otomatis yang halus, plus mesin dan rem.",
    examples: "Honda Vario, Yamaha N-Max",
    icon: Gauge,
    popular: true,
  },
  {
    name: "Motor Trail",
    price: "Rp 400.000",
    desc: "Dirancang untuk medan berat / off-road. Fokus pada ketahanan suspensi, rem, dan daya dorong mesin.",
    examples: "Kawasaki KLX, Honda CRF",
    icon: Mountain,
  },
  {
    name: "Motor Sport",
    price: "Rp 500.000",
    desc: "Fokus pada performa tinggi & keselamatan. Pemeriksaan rem, suspensi, mesin, dan sistem pengapian.",
    examples: "Honda CBR250RR, Kawasaki Ninja 250",
    icon: Zap,
  },
];

const INCLUDED = [
  "50+ titik inspeksi menyeluruh",
  "Pemeriksaan eksterior & rangka",
  "Pemeriksaan interior & kelistrikan",
  "Pemeriksaan mesin & transmisi",
  "Indikasi bekas banjir & tabrakan",
  "Laporan digital lengkap (PDF)",
  "Rekomendasi & estimasi harga",
  "Inspektor profesional berpengalaman",
];

export default function PaketPage() {
  const [tab, setTab] = useState<"mobil" | "motor">("mobil");
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleBook = () => {
    // (#1) Customer / tamu -> langsung ke form booking. Tamu baru akan diminta
    // login/daftar saat menekan Konfirmasi (isian tidak hilang).
    if (user && user.role !== "customer") {
      navigate(`/${user.role}/dashboard`);
    } else {
      navigate("/booking/new");
    }
  };
  const categories = tab === "mobil" ? MOBIL : MOTOR;

  return (
    <div className="flex flex-col min-h-screen">
      <PublicNavbar />

      {/* Header (navy) */}
      <section className="relative overflow-hidden py-24 text-white" style={{ background: "radial-gradient(120% 120% at 15% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)" }}>
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "46px 46px" }} />
        <div className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl" />
        <div className="relative z-10 mx-auto max-w-4xl px-4 text-center">
          <p className="mb-3 text-xs font-black uppercase tracking-[0.35em] text-sky-300">Paket Inspeksi</p>
          <h1 className="mb-6 text-4xl font-black tracking-tight md:text-5xl">Pilihan Paket Inspeksi</h1>
          <p className="text-lg leading-relaxed text-blue-100/80">
            Harga inspeksi disesuaikan dengan jenis kendaraan Anda. Tersedia untuk mobil maupun motor dengan kualitas inspeksi standar.
          </p>
        </div>
      </section>

      {/* Toggle Mobil / Motor */}
      <section className="bg-white pt-12">
        <div className="max-w-md mx-auto px-4">
          <div className="bg-slate-100 p-1.5 rounded-2xl flex gap-1.5">
            <button
              onClick={() => setTab("mobil")}
              className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                tab === "mobil" ? "bg-blue-600 text-white shadow-lg shadow-blue-100" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Car size={18} /> Mobil
            </button>
            <button
              onClick={() => setTab("motor")}
              className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                tab === "motor" ? "bg-blue-600 text-white shadow-lg shadow-blue-100" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Bike size={18} /> Motor
            </button>
          </div>
        </div>
      </section>

      {/* Category cards */}
      <section className="py-12 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {categories.map((cat) => (
              <div
                key={cat.name}
                className={`relative bg-white rounded-3xl border p-7 flex flex-col transition-all duration-300 hover:shadow-xl ${
                  cat.popular ? "ring-2 ring-blue-200 shadow-lg" : "border-slate-100"
                }`}
              >
                {cat.popular && (
                  <span className="absolute top-5 right-5 bg-blue-600 text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wide">
                    Populer
                  </span>
                )}

                <div className="bg-blue-100 text-blue-600 w-14 h-14 rounded-2xl flex items-center justify-center mb-5">
                  <cat.icon size={28} />
                </div>

                <h3 className="text-lg font-black text-slate-900 mb-2 leading-tight pr-16">{cat.name}</h3>
                <p className="text-3xl font-black text-blue-600 mb-4">{cat.price}</p>
                <p className="text-sm text-slate-500 leading-relaxed mb-5 flex-1">{cat.desc}</p>

                <div className="bg-slate-50 rounded-xl p-3 mb-6">
                  <p className="text-[10px] uppercase font-bold text-slate-400 mb-1 tracking-wide">Contoh</p>
                  <p className="text-xs font-semibold text-slate-600">{cat.examples}</p>
                </div>

                <Button onClick={handleBook} className="w-full bg-blue-600 hover:bg-blue-700 py-5 h-auto rounded-xl font-bold mt-auto">
                  Book Inspeksi Sekarang
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What's included */}
      <section className="py-24 bg-slate-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-slate-900 mb-4">Semua Paket Sudah Termasuk</h2>
            <p className="text-slate-500 max-w-2xl mx-auto">Apapun kategori yang Anda pilih, kualitas inspeksi tetap menyeluruh.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {INCLUDED.map((item) => (
              <div key={item} className="flex items-center gap-3 bg-white p-5 rounded-2xl border border-slate-100">
                <div className="bg-green-100 text-green-600 w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
                  <Check size={18} />
                </div>
                <span className="font-medium text-slate-700">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-white">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-black text-slate-900 mb-4">Masih Bingung Pilih Paket?</h2>
          <p className="text-slate-500 mb-8">Tim kami siap membantu menentukan paket yang tepat untuk kendaraan Anda.</p>
          <Link to="/kontak">
            <Button size="lg" className="bg-blue-600 hover:bg-blue-700 rounded-xl px-8 py-6 h-auto text-lg font-bold">
              Hubungi Kami <ArrowRight className="ml-2" size={20} />
            </Button>
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
