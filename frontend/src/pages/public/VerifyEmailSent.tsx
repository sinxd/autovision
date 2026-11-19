import { useLocation, Link } from "react-router-dom";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MailCheck, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import logo from "@/assets/logo.png";

export default function VerifyEmailSent() {
  const location = useLocation();
  const state = (location.state || {}) as { email?: string; emailSent?: boolean };
  const email = state.email || "";
  const [resending, setResending] = useState(false);

  const handleResend = async () => {
    if (!email) return toast.error("Email tidak diketahui. Silakan login untuk kirim ulang.");
    setResending(true);
    try {
      await api.post("/auth/resend-verification", { email });
      toast.success("Tautan verifikasi baru telah dikirim. Cek email Anda.");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mengirim ulang.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden p-4" style={{ background: "radial-gradient(120% 120% at 50% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)" }}>
      <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
      <div className="pointer-events-none absolute -top-20 right-1/4 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl" />
      <Card className="relative z-10 w-full max-w-md border-none shadow-xl rounded-3xl">
        <CardContent className="p-10 text-center">
          <img src={logo} alt="AutoVision" className="h-10 mx-auto mb-8 object-contain" />
          <div className="bg-blue-50 text-blue-600 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
            <MailCheck size={40} />
          </div>
          <h1 className="text-2xl font-black text-slate-900 mb-3">Cek Email Anda</h1>
          <p className="text-slate-500 leading-relaxed mb-2">
            Kami telah mengirim tautan verifikasi ke
          </p>
          {email && <p className="font-bold text-slate-800 mb-6">{email}</p>}
          <p className="text-sm text-slate-500 mb-8">
            Silakan klik tautan di email tersebut untuk mengaktifkan akun, lalu Anda bisa login.
          </p>

          {state.emailSent === false && (
            <div className="bg-amber-50 border border-amber-100 text-amber-700 text-sm rounded-xl p-3 mb-6">
              Email gagal dikirim otomatis. Pastikan konfigurasi email server sudah benar, atau hubungi admin.
            </div>
          )}

          <Button
            onClick={handleResend}
            variant="outline"
            className="w-full rounded-xl mb-3"
            disabled={resending}
          >
            {resending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Kirim Ulang Email Verifikasi
          </Button>
          <Link to="/login">
            <Button variant="ghost" className="w-full rounded-xl">Kembali ke Login</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
