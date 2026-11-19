import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Loader2, ChevronLeft, User, Mail, Phone, Lock, Eye, EyeOff,
  ShieldCheck, FileText, Wrench,
} from "lucide-react";
import logo from "@/assets/logo.png";
import { passwordSchema } from "@/lib/password";
import { normalisasiTelepon, teleponValid, PESAN_TELEPON } from "@/lib/telepon";
import SyaratPassword from "@/components/shared/SyaratPassword";

const registerSchema = z.object({
  fullName: z.string().min(3, { message: "Nama lengkap minimal 3 karakter" }),
  email: z.string().email({ message: "Format email tidak valid" }),
  phone: z.string().refine(teleponValid, { message: PESAN_TELEPON }),
  password: passwordSchema,
  confirmPassword: z.string().min(1, { message: "Konfirmasi password wajib diisi" }),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Password tidak cocok",
  path: ["confirmPassword"],
});

type RegisterFormValues = z.infer<typeof registerSchema>;

const FEATURES = [
  { icon: ShieldCheck, text: "Pemeriksaan menyeluruh: eksterior, interior & mesin" },
  { icon: FileText, text: "Laporan inspeksi lengkap, siap diunduh (PDF)" },
  { icon: Wrench, text: "Rekomendasi bengkel tepercaya di kota Anda" },
];

export default function RegisterPage() {
  const { register: registerUser, user, isLoading: isAuthLoading } = useAuth();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (!isAuthLoading && user) {
      navigate(`/${user.role}/dashboard`, { replace: true });
    }
  }, [user, isAuthLoading, navigate]);

  const {
    register: formRegister,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterFormValues) => {
    setIsSubmitting(true);
    try {
      const result = await registerUser({
        name: data.fullName,
        email: data.email,
        phone: normalisasiTelepon(data.phone),
        password: data.password,
      });

      // Akun perlu verifikasi email -> arahkan ke halaman info, bukan dashboard
      toast.success("Pendaftaran berhasil!");
      navigate("/verify-email-sent", { state: { email: data.email, emailSent: result?.emailSent } });
    } catch (error: any) {
      toast.error(error.toString());
    } finally {
      setIsSubmitting(false);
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
        <div
          className="absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage:
              "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div className="pointer-events-none absolute -top-28 -right-24 h-96 w-96 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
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
            Mulai dari sini.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-blue-100/80">
            Buat akun untuk memesan inspeksi kendaraan dan memantau hasilnya —
            semua dalam satu tempat.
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
      <main className="relative flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 py-16 lg:bg-white sm:px-10">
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
              Daftar akun
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Buat akun baru untuk mulai booking inspeksi
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fullName" className="text-sm font-semibold text-slate-700">Nama Lengkap</Label>
              <div className="relative">
                <User size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input id="fullName" placeholder="Nama lengkap Anda" {...formRegister("fullName")}
                  className={`h-12 rounded-xl pl-11 ${errors.fullName ? "border-red-400 focus-visible:ring-red-300" : ""}`} />
              </div>
              {errors.fullName && <p className="text-xs font-medium text-red-500">{errors.fullName.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-semibold text-slate-700">Email</Label>
              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input id="email" type="email" placeholder="nama@email.com" {...formRegister("email")}
                  className={`h-12 rounded-xl pl-11 ${errors.email ? "border-red-400 focus-visible:ring-red-300" : ""}`} />
              </div>
              {errors.email && <p className="text-xs font-medium text-red-500">{errors.email.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone" className="text-sm font-semibold text-slate-700">Nomor HP</Label>
              <div className="relative">
                <Phone size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input id="phone" type="tel" inputMode="tel" placeholder="081234567890" {...formRegister("phone")}
                  className={`h-12 rounded-xl pl-11 ${errors.phone ? "border-red-400 focus-visible:ring-red-300" : ""}`} />
              </div>
              {errors.phone && <p className="text-xs font-medium text-red-500">{errors.phone.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-semibold text-slate-700">Password</Label>
              <div className="relative">
                <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input id="password" type={showPassword ? "text" : "password"} placeholder="••••••••" {...formRegister("password")}
                  className={`h-12 rounded-xl pl-11 pr-11 ${errors.password ? "border-red-400 focus-visible:ring-red-300" : ""}`} />
                <button type="button" onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <SyaratPassword password={watch("password") || ""} />
              {errors.password && <p className="text-xs font-medium text-red-500">{errors.password.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword" className="text-sm font-semibold text-slate-700">Konfirmasi Password</Label>
              <div className="relative">
                <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input id="confirmPassword" type={showConfirm ? "text" : "password"} placeholder="••••••••" {...formRegister("confirmPassword")}
                  className={`h-12 rounded-xl pl-11 pr-11 ${errors.confirmPassword ? "border-red-400 focus-visible:ring-red-300" : ""}`} />
                <button type="button" onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700">
                  {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.confirmPassword && <p className="text-xs font-medium text-red-500">{errors.confirmPassword.message}</p>}
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-12 w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 text-base font-bold shadow-lg shadow-blue-600/20 transition-all hover:from-blue-700 hover:to-blue-800 hover:shadow-blue-600/30 mt-2"
            >
              {isSubmitting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memproses…</>
              ) : (
                "Daftar Sekarang"
              )}
            </Button>
          </form>

          <p className="mt-7 text-center text-sm text-slate-500">
            Sudah punya akun?{" "}
            <Link to="/login" className="font-bold text-blue-600 hover:underline">
              Masuk di sini
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
