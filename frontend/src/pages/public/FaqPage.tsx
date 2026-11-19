import { useState } from "react";
import PublicNavbar from "@/components/layout/PublicNavbar";
import { ChevronDown, ChevronUp, MessageCircle, ShieldQuestion, HelpCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import Footer from "@/components/layout/Footer";
import logo from "@/assets/logo.png";

interface FaqItem {
  question: string;
  answer: string;
}

interface FaqCategory {
  title: string;
  items: FaqItem[];
}

export default function FaqPage() {
  const [activeCategory, setActiveCategory] = useState(0);
  const [openIndexes, setOpenIndexes] = useState<number[]>([]);

  const toggleAccordion = (index: number) => {
    if (openIndexes.includes(index)) {
      setOpenIndexes(openIndexes.filter((i) => i !== index));
    } else {
      setOpenIndexes([...openIndexes, index]);
    }
  };

  const faqData: FaqCategory[] = [
    {
      title: "Umum",
      items: [
        {
          question: "Apa itu Auto Vision?",
          answer: "Auto Vision adalah platform penyedia layanan jasa inspeksi mobil dan motor bekas secara independen dan tepercaya. Kami membantu calon pembeli mengetahui kondisi riil kendaraan sebelum melakukan transaksi pembelian agar terhindar dari kerugian."
        },
        {
          question: "Mengapa saya harus melakukan inspeksi kendaraan bekas?",
          answer: "Membeli kendaraan bekas memiliki risiko tinggi seperti bekas tabrakan hebat, bekas terendam banjir, odometer yang diputar, atau masalah mesin tersembunyi. Inspeksi menyeluruh dari Auto Vision memberikan laporan detail 50+ titik untuk memastikan kondisi kendaraan yang sebenarnya."
        },
        {
          question: "Apakah Auto Vision memihak kepada penjual?",
          answer: "Tidak. Auto Vision adalah pihak ketiga yang independen. Kami bekerja sepenuhnya untuk kepentingan Anda sebagai pemesan laporan, memberikan hasil pemeriksaan apa adanya secara transparan dan objektif."
        }
      ]
    },
    {
      title: "Booking & Pembayaran",
      items: [
        {
          question: "Bagaimana cara memesan layanan inspeksi?",
          answer: "Anda cukup melakukan registrasi dan masuk ke Dashboard. Pilih menu 'Booking Baru', lalu lengkapi detail tipe kendaraan, merk, model, alamat lokasi pemeriksaan, serta waktu yang Anda inginkan. Setelah itu lakukan pembayaran paling lambat 2 jam setelah booking dibuat untuk mengonfirmasi pesanan. Booking yang belum dibayar sampai batas tersebut dibatalkan otomatis."
        },
        {
          question: "Metode pembayaran apa saja yang tersedia?",
          answer: "Kami menggunakan Midtrans Payment Gateway yang mendukung pembayaran tepercaya melalui Transfer Bank (Virtual Account), Kartu Kredit, GoPay, ShopeePay, QRIS, dan metode e-wallet lainnya."
        },
        {
          question: "Apakah saya bisa menjadwalkan ulang (reschedule) inspeksi?",
          answer: "Ya, reschedule dapat dilakukan maksimal 24 jam sebelum jadwal inspeksi yang ditentukan dengan menghubungi layanan customer service kami di nomor yang tertera pada menu Kontak."
        }
      ]
    },
    {
      title: "Inspeksi & Laporan",
      items: [
        {
          question: "Berapa lama proses inspeksi berlangsung?",
          answer: "Proses pemeriksaan fisik di lokasi memakan waktu sekitar 60 hingga 90 menit tergantung pada kondisi fisik kendaraan dan kemudahan akses ke bagian-bagian mesin."
        },
        {
          question: "Kapan saya akan menerima laporan hasil inspeksi?",
          answer: "Laporan digital lengkap beserta foto-foto dan skor kelayakan akan diterbitkan langsung di akun Anda maksimal 2 jam setelah inspektur selesai melakukan pengecekan di lokasi."
        },
        {
          question: "Titik apa saja yang diperiksa saat inspeksi?",
          answer: "Kami memeriksa 50+ titik penting yang mencakup kondisi eksterior (bodi dan cat), interior (instrumen, AC, jok), mesin (kebocoran, suara, performa), kaki-kaki, kelistrikan komputer (OBD Scanner jika kompatibel), dokumen kendaraan, hingga indikasi bekas banjir atau tabrakan."
        }
      ]
    }
  ];

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {/* Navbar */}
      <PublicNavbar />

      {/* Hero Section */}
      <section className="bg-[#060F24] bg-[radial-gradient(120%_120%_at_15%_0%,#1E3A8A_0%,#0B1B3B_55%,#060F24_100%)] text-white py-20 text-center relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <HelpCircle size={48} className="mx-auto text-blue-400 mb-4 animate-bounce" />
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl mb-4">Frequently Asked Questions</h1>
            <p className="text-xl text-blue-100 max-w-2xl mx-auto">
              Temukan jawaban cepat untuk pertanyaan-pertanyaan yang paling sering diajukan mengenai layanan kami.
            </p>
          </motion.div>
        </div>
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500 rounded-full blur-3xl opacity-20 -translate-y-1/2 translate-x-1/3" />
      </section>

      {/* FAQ Main Content */}
      <section className="py-20 flex-1">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            {/* Sidebar Categories */}
            <div className="lg:col-span-1 space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-4 px-3">Kategori</h3>
              {faqData.map((category, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setActiveCategory(idx);
                    setOpenIndexes([]);
                  }}
                  className={`w-full text-left py-3 px-4 rounded-xl font-bold transition-all text-sm ${
                    activeCategory === idx
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-600/10"
                      : "bg-white text-slate-600 border border-slate-100 hover:bg-slate-100"
                  }`}
                >
                  {category.title}
                </button>
              ))}
            </div>

            {/* Accordion Questions */}
            <div className="lg:col-span-3 space-y-4">
              <motion.div
                key={activeCategory}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4 }}
                className="space-y-4"
              >
                <h2 className="text-2xl font-black text-slate-800 mb-6">{faqData[activeCategory].title}</h2>
                {faqData[activeCategory].items.map((item, idx) => {
                  const isOpen = openIndexes.includes(idx);
                  return (
                    <div
                      key={idx}
                      className="bg-white border border-slate-150/80 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow"
                    >
                      <button
                        onClick={() => toggleAccordion(idx)}
                        className="w-full flex justify-between items-center p-6 text-left focus:outline-none"
                      >
                        <span className="font-bold text-slate-900 pr-4">{item.question}</span>
                        {isOpen ? (
                          <ChevronUp className="text-blue-600 shrink-0" size={18} />
                        ) : (
                          <ChevronDown className="text-slate-400 shrink-0" size={18} />
                        )}
                      </button>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.3 }}
                          >
                            <div className="p-6 pt-0 border-t border-slate-50 text-slate-600 leading-relaxed text-sm bg-slate-50/30">
                              {item.answer}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
