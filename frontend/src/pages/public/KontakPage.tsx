import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Phone, Mail, MapPin, Loader2, Clock } from "lucide-react";
import Footer from "@/components/layout/Footer";
import PublicNavbar from "@/components/layout/PublicNavbar";
import api from "@/lib/api";
import { toast } from "sonner";

const CONTACT_INFO = [
  { icon: Phone, title: "Telepon & WhatsApp", value: "+62 896-7938-2029" },
  { icon: Mail, title: "Email", value: "halo.autovision@gmail.com" },
  { icon: MapPin, title: "Kantor Pusat", value: "Jl. Otomotif No. 123, Jakarta Selatan, DKI Jakarta" },
  { icon: Clock, title: "Jam Operasional", value: "Senin - Sabtu, 08.00 - 17.00 WIB" },
];

export default function KontakPage() {
  const [contactData, setContactData] = useState({ name: "", email: "", subject: "", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactData.name || !contactData.email || !contactData.subject || !contactData.message) {
      return toast.warning("Semua field wajib diisi.");
    }
    setIsSubmitting(true);
    try {
      await api.post("/contact", contactData);
      toast.success("Pesan Anda telah berhasil dikirim!");
      setContactData({ name: "", email: "", subject: "", message: "" });
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mengirim pesan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <PublicNavbar />

      {/* Header (navy) */}
      <section className="relative overflow-hidden py-24 text-white" style={{ background: "radial-gradient(120% 120% at 15% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)" }}>
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "46px 46px" }} />
        <div className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl" />
        <div className="relative z-10 mx-auto max-w-4xl px-4 text-center">
          <p className="mb-3 text-xs font-black uppercase tracking-[0.35em] text-sky-300">Hubungi Kami</p>
          <h1 className="mb-6 text-4xl font-black tracking-tight md:text-5xl">
            Mari Terhubung dengan <span className="text-sky-400">AutoVision</span>
          </h1>
          <p className="text-lg leading-relaxed text-blue-100/80">
            Punya pertanyaan tentang layanan kami? Tim kami siap membantu memberikan solusi terbaik untuk kebutuhan inspeksi kendaraan Anda.
          </p>
        </div>
      </section>

      {/* Content */}
      <section className="py-24 bg-white overflow-hidden relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
            {/* Contact info */}
            <div>
              <h2 className="text-2xl font-black text-slate-900 mb-8 tracking-tight">Informasi Kontak</h2>
              <div className="space-y-8">
                {CONTACT_INFO.map((info) => (
                  <div key={info.title} className="flex items-start gap-4">
                    <div className="bg-blue-100 text-blue-600 p-4 rounded-2xl shrink-0">
                      <info.icon size={24} />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 mb-1">{info.title}</h4>
                      <p className="text-slate-500">{info.value}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Contact form */}
            <div className="bg-slate-50 p-8 md:p-12 rounded-[2.5rem] border border-slate-100 relative">
              <h2 className="text-2xl font-black text-slate-900 mb-8 tracking-tight">Kirim Pesan</h2>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">Nama Lengkap</label>
                    <Input
                      placeholder="John Doe"
                      className="bg-white border-none py-6 rounded-xl h-auto"
                      value={contactData.name}
                      onChange={(e) => setContactData({ ...contactData, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700">Email</label>
                    <Input
                      type="email"
                      placeholder="john@example.com"
                      className="bg-white border-none py-6 rounded-xl h-auto"
                      value={contactData.email}
                      onChange={(e) => setContactData({ ...contactData, email: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">Subjek</label>
                  <Input
                    placeholder="Tanya paket inspeksi"
                    className="bg-white border-none py-6 rounded-xl h-auto"
                    value={contactData.subject}
                    onChange={(e) => setContactData({ ...contactData, subject: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700">Pesan</label>
                  <textarea
                    className="w-full bg-white border-none p-4 rounded-xl min-h-[150px] outline-none text-sm"
                    placeholder="Tuliskan pesan Anda di sini..."
                    value={contactData.message}
                    onChange={(e) => setContactData({ ...contactData, message: e.target.value })}
                    required
                  ></textarea>
                </div>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-blue-600 hover:bg-blue-700 py-7 h-auto rounded-xl text-lg font-bold flex items-center justify-center gap-2"
                >
                  {isSubmitting && <Loader2 className="animate-spin" size={20} />}
                  {isSubmitting ? "Mengirim..." : "Kirim Pesan"}
                </Button>
              </form>
            </div>
          </div>
        </div>

        <div className="absolute top-0 right-0 translate-x-1/3 -translate-y-1/3 w-80 h-80 border-[40px] border-blue-50 rounded-full" />
      </section>

      <Footer />
    </div>
  );
}
