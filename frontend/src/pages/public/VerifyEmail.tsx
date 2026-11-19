import { useEffect, useState, useRef } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import logo from "@/assets/logo.png";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { updateUser } = useAuth();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return; // cegah double-call (StrictMode)
    ran.current = true;

    const token = params.get("token");
    if (!token) {
      setStatus("error");
      setMessage("Tautan verifikasi tidak valid.");
      return;
    }

    const verify = async () => {
      try {
        const res = await api.get(`/auth/verify-email?token=${token}`);
        const userData = res.data;
        // Langsung login setelah verifikasi
        updateUser(userData);
        setStatus("success");
        setMessage("Email berhasil diverifikasi! Anda akan diarahkan ke dashboard.");
        setTimeout(() => {
          navigate(`/${userData.role}/dashboard`, { replace: true });
        }, 1800);
      } catch (error: any) {
        setStatus("error");
        setMessage(error.response?.data?.message || "Verifikasi gagal. Tautan mungkin sudah kedaluwarsa.");
      }
    };
    verify();
  }, [params, navigate, updateUser]);

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden p-4" style={{ background: "radial-gradient(120% 120% at 50% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)" }}>
      <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
      <div className="pointer-events-none absolute -top-20 right-1/4 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl" />
      <Card className="relative z-10 w-full max-w-md border-none shadow-xl rounded-3xl">
        <CardContent className="p-10 text-center">
          <img src={logo} alt="AutoVision" className="h-10 mx-auto mb-8 object-contain" />

          {status === "loading" && (
            <>
              <Loader2 size={48} className="animate-spin text-blue-600 mx-auto mb-6" />
              <h1 className="text-xl font-black text-slate-900">Memverifikasi...</h1>
            </>
          )}

          {status === "success" && (
            <>
              <div className="bg-green-50 text-green-600 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                <CheckCircle2 size={40} />
              </div>
              <h1 className="text-2xl font-black text-slate-900 mb-3">Verifikasi Berhasil!</h1>
              <p className="text-slate-500">{message}</p>
            </>
          )}

          {status === "error" && (
            <>
              <div className="bg-red-50 text-red-600 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                <XCircle size={40} />
              </div>
              <h1 className="text-2xl font-black text-slate-900 mb-3">Verifikasi Gagal</h1>
              <p className="text-slate-500 mb-8">{message}</p>
              <Link to="/login">
                <Button className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 rounded-xl">Kembali ke Login</Button>
              </Link>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
