import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { KeyRound, Loader2, CheckCircle2 } from "lucide-react";
import api from "@/lib/api";
import { passwordValid, PESAN_PASSWORD } from "@/lib/password";
import SyaratPassword from "@/components/shared/SyaratPassword";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();
  
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!token) {
        toast.error("Token tidak valid atau hilang.");
        return;
    }

    if (!passwordValid(password)) {
      toast.error(PESAN_PASSWORD);
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Password tidak cocok.");
      return;
    }

    setIsLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      toast.success("Password Anda telah berhasil direset!");
      setIsSuccess(true);
      setTimeout(() => navigate("/login"), 3000);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mereset password.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden p-4" style={{ background: "radial-gradient(120% 120% at 50% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)" }}>
      <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
      <div className="pointer-events-none absolute -top-20 right-1/4 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl" />
      <Card className="relative z-10 w-full max-w-md shadow-xl border-none">
        {!isSuccess ? (
          <>
            <CardHeader className="space-y-4 pb-8 text-center">
              <div className="flex justify-center">
                <div className="bg-blue-100 p-3 rounded-2xl text-blue-600 shadow-sm">
                  <KeyRound size={32} />
                </div>
              </div>
              <div className="space-y-1">
                <CardTitle className="text-2xl font-bold tracking-tight">Setel Ulang Password</CardTitle>
                <CardDescription className="text-slate-500">
                  Masukkan password baru Anda untuk mengamankan akun.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="password">Password Baru</Label>
                  <Input 
                    id="password" 
                    type="password" 
                    placeholder="••••••••" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <SyaratPassword password={password} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Konfirmasi Password</Label>
                  <Input 
                    id="confirmPassword" 
                    type="password" 
                    placeholder="••••••••" 
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={isLoading} className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 py-6 text-base font-semibold">
                  {isLoading ? <Loader2 className="animate-spin mr-2" /> : null}
                  Simpan Password Baru
                </Button>
              </form>
            </CardContent>
          </>
        ) : (
          <CardContent className="pt-12 pb-8 flex flex-col items-center text-center">
            <div className="bg-green-100 p-4 rounded-full text-green-600 mb-6">
              <CheckCircle2 size={48} />
            </div>
            <h3 className="text-2xl font-bold mb-2">Berhasil!</h3>
            <p className="text-slate-500 mb-8 max-w-xs">
              Password Anda telah diperbarui. Anda akan diarahkan ke halaman login dalam beberapa detik.
            </p>
            <Link to="/login" className="w-full">
              <Button variant="outline" className="w-full py-6">Login Sekarang</Button>
            </Link>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
