import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { useAuth, type LangkahOtp } from "@/context/AuthContext";
import { InputKode, KirimUlangKode } from "@/components/shared/KodeVerifikasi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Loader2, ChevronLeft, Mail, Lock, Eye, EyeOff,
  ShieldCheck, FileText, Wrench, MailCheck,
} from "lucide-react";
import logo from "@/assets/logo.png";
import GoogleLoginButton from "@/components/auth/GoogleLoginButton";

const loginSchema = z.object({
  email: z.string().email({ message: "Format email tidak valid" }),
  password: z.string().min(1, { message: "Password wajib diisi" }), // aturan 8 karakter berlaku saat membuat password baru
});

type LoginFormValues = z.infer<typeof loginSchema>;

const FEATURES = [
  { icon: ShieldCheck, text: "Pemeriksaan menyeluruh: eksterior, interior & mesin" },
  { icon: FileText, text: "Laporan inspeksi lengkap, siap diunduh (PDF)" },
  { icon: Wrench, text: "Rekomendasi bengkel tepercaya di kota Anda" },
];

export default function LoginPage() {
  const { user, login, verifikasiOtp, kirimUlangOtp, isLoading: isAuthLoading } = useAuth();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Verifikasi dua langkah: setelah password benar, perangkat baru wajib memasukkan kode dari email.
  const [otp, setOtp] = useState<LangkahOtp | null>(null);
  const [kode, setKode] = useState("");
  const [ingatPerangkat, setIngatPerangkat] = useState(true);

  useEffect(() => {
    if (!isAuthLoading && user) {
      // (#1) Jika ada booking tertunda dari tamu, kembalikan ke form booking
      // untuk menyelesaikan konfirmasi.
      if (user.role === "customer" && sessionStorage.getItem("pendingBooking")) {
        navigate("/booking/new", { replace: true });
        return;
      }
      navigate(`/${user.role}/dashboard`, { replace: true });
    }
  }, [user, isAuthLoading, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormValues) => {
    setIsSubmitting(true);
    try {
      const hasil = await login(data.email, data.password);
      if (hasil !== true) {
        setKode("");
        setOtp(hasil);
        toast.info(hasil.message || "Kode verifikasi telah dikirim ke email Anda.");
        return;
      }
      toast.success("Berhasil masuk!");
    } catch (error: any) {
      // Akun belum verifikasi -> arahkan ke halaman cek email
      if (error?.needVerification) {
        toast.warning("Email Anda belum diverifikasi.");
        navigate("/verify-email-sent", { state: { email: error.email || data.email } });
        return;
      }
      toast.error(error?.message || error?.toString?.() || "Login gagal.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const kirimKode = async (k = kode) => {
    if (!otp || k.length !== 6 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await verifikasiOtp(otp.challenge, k, ingatPerangkat);
      toast.success("Berhasil masuk!");
    } catch (error: any) {
      toast.error(error?.message || "Kode tidak valid.");
      setKode("");
      if (error?.sesi_berakhir) setOtp(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const kirimUlang = async () => {
    if (!otp) return;
    try {
      toast.success(await kirimUlangOtp(otp.challenge));
    } catch (error: any) {
      toast.error(error?.message || "Gagal mengirim ulang kode.");
      if (error?.sesi_berakhir) setOtp(null);
      throw error;
    }
  };

  return (
    <div className="min-h-screen w-full lg:grid lg:grid-cols-2 bg-white">
      {/* ============ KIRI — Panel brand (sembunyi di mobile) ============ */}
      <aside
        className="relative hidden lg:flex flex-col justify-between overflow-hidden p-14 text-white"
        style={{
          background:
            "radial-gradient(120% 120% at 0% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)",
        }}
      >
        {/* grid blueprint */}
        <div
          className="absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage:
              "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        {/* cahaya lembut */}
        <div className="pointer-events-none absolute -top-28 -right-24 h-96 w-96 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
        {/* cincin "scan" dekoratif */}
        <div className="pointer-events-none absolute right-12 top-1/2 hidden xl:block -translate-y-1/2">
          <div className="h-72 w-72 rounded-full border border-white/10" />
          <div className="absolute inset-6 rounded-full border border-white/10" />
          <div className="absolute inset-14 rounded-full border border-sky-400/20" />
        </div>

        <div className="relative z-10 flex items-center gap-2">
          <span className="text-xs font-black uppercase tracking-[0.4em] text-sky-300">
            AutoVision
          </span>
        </div>

        <div className="relative z-10 max-w-md">
          <div className="mb-5 h-1 w-12 rounded-full bg-sky-400" />
          <h1 className="text-4xl font-black leading-tight tracking-tight xl:text-5xl">
            Yakin sebelum membeli.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-blue-100/80">
            Inspeksi independen untuk mobil &amp; motor bekas. Periksa kondisi
            sebenarnya, lalu putuskan dengan tenang.
          </p>

          <ul className="mt-9 space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon size={17} className="text-sky-300" />
                </span>
                <span className="text-sm text-blue-50/90">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-blue-200/50">
          © {new Date().getFullYear()} AutoVision · Inspeksi Kendaraan
        </p>
      </aside>

      {/* ============ KANAN — Form ============ */}
      <main className="relative flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 py-10 lg:bg-white sm:px-10">
        <div className="absolute left-6 top-6 sm:left-10 sm:top-8">
          <Link
            to="/"
            className="group inline-flex items-center text-xs font-bold uppercase tracking-widest text-slate-400 transition-colors hover:text-blue-600"
          >
            <ChevronLeft size={16} className="mr-1.5 transition-transform group-hover:-translate-x-1" />
            Beranda
          </Link>
        </div>

        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <img src={logo} alt="AutoVision" className="mx-auto h-11 w-auto object-contain" />
            <h2 className="mt-6 text-3xl font-black tracking-tight text-slate-900">
              Selamat datang
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Masuk untuk melanjutkan ke akun Anda
            </p>
          </div>

          {otp ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                <MailCheck size={20} className="mt-0.5 shrink-0 text-blue-600" />
                <div className="text-sm text-slate-600">
                  <p className="font-bold text-slate-800">Verifikasi dua langkah</p>
                  <p className="mt-0.5">
                    Masukkan 6 digit kode yang kami kirim ke <b className="text-slate-800">{otp.email}</b>.
                    Kode berlaku {otp.berlaku_menit || 10} menit.
                  </p>
                </div>
              </div>
              <InputKode value={kode} onChange={setKode} onLengkap={kirimKode} disabled={isSubmitting} />
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={ingatPerangkat}
                  onChange={(e) => setIngatPerangkat(e.target.checked)}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                Ingat perangkat ini selama 30 hari
              </label>
              <Button
                type="button"
                onClick={() => kirimKode()}
                disabled={isSubmitting || kode.length !== 6}
                className="h-12 w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 text-base font-bold shadow-lg shadow-blue-600/20"
              >
                {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memeriksa…</> : "Verifikasi & Masuk"}
              </Button>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => { setOtp(null); setKode(""); }}
                  className="text-sm font-semibold text-slate-500 hover:text-slate-800"
                >
                  ← Kembali
                </button>
                <KirimUlangKode onKirim={kirimUlang} />
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Tidak menerima email? Periksa folder Spam/Promosi. Jangan berikan kode ini kepada siapa pun.
              </p>
            </div>
          ) : (
          <>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-semibold text-slate-700">Email</Label>
              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  id="email"
                  type="email"
                  placeholder="nama@email.com"
                  {...register("email")}
                  className={`h-12 rounded-xl pl-11 ${errors.email ? "border-red-400 focus-visible:ring-red-300" : ""}`}
                />
              </div>
              {errors.email && (
                <p className="text-xs font-medium text-red-500">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-sm font-semibold text-slate-700">Password</Label>
                <Link to="/forgot-password" className="text-xs font-semibold text-blue-600 hover:underline">
                  Lupa password?
                </Link>
              </div>
              <div className="relative">
                <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  {...register("password")}
                  className={`h-12 rounded-xl pl-11 pr-11 ${errors.password ? "border-red-400 focus-visible:ring-red-300" : ""}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs font-medium text-red-500">{errors.password.message}</p>
              )}
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-12 w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 text-base font-bold shadow-lg shadow-blue-600/20 transition-all hover:from-blue-700 hover:to-blue-800 hover:shadow-blue-600/30"
            >
              {isSubmitting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memproses…</>
              ) : (
                "Masuk"
              )}
            </Button>
          </form>

          <div className="mt-6">
            <GoogleLoginButton />
          </div>

          <p className="mt-7 text-center text-sm text-slate-500">
            Belum punya akun?{" "}
            <Link to="/register" className="font-bold text-blue-600 hover:underline">
              Daftar sekarang
            </Link>
          </p>
          </>
          )}
        </div>
      </main>
    </div>
  );
}
