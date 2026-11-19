import React from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Car, Mail } from "lucide-react";

import api from "@/lib/api";
import { Loader2 } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    
    setIsLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      toast.success("Link pemulihan telah dikirim ke email Anda!");
      setIsSubmitted(true);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mengirim link pemulihan.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden p-4" style={{ background: "radial-gradient(120% 120% at 50% 0%, #1E3A8A 0%, #0B1B3B 55%, #060F24 100%)" }}>
      <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
      <div className="pointer-events-none absolute -top-20 right-1/4 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl" />
      <Card className="relative z-10 w-full max-w-md shadow-xl border-none text-center">
        {!isSubmitted ? (
          <>
            <CardHeader className="space-y-4 pb-8">
              <div className="flex justify-center">
                <div className="bg-blue-100 p-3 rounded-2xl text-blue-600 shadow-sm">
                  <Mail size={32} />
                </div>
              </div>
              <div className="space-y-1">
                <CardTitle className="text-2xl font-bold tracking-tight">Lupa Password?</CardTitle>
                <CardDescription className="text-slate-500">
                  Masukkan email Anda untuk menerima link pemulihan password.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2 text-left">
                  <Label htmlFor="email">Email</Label>
                  <Input 
                    id="email" 
                    type="email" 
                    placeholder="john@example.com" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={isLoading} className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 py-6 text-base font-semibold">
                  {isLoading ? <Loader2 className="animate-spin mr-2" /> : null}
                  Kirim Link Pemulihan
                </Button>
              </form>
            </CardContent>
          </>
        ) : (
          <CardContent className="pt-12 pb-8 flex flex-col items-center">
            <div className="bg-green-100 p-4 rounded-full text-green-600 mb-6">
              <Mail size={48} />
            </div>
            <h3 className="text-2xl font-bold mb-2">Periksa Email Anda</h3>
            <p className="text-slate-500 mb-8 max-w-xs">
              Kami telah mengirimkan instruksi pemulihan password ke <strong>{email}</strong>.
            </p>
            <Link to="/login" className="w-full">
              <Button variant="outline" className="w-full py-6">Kembali ke Login</Button>
            </Link>
          </CardContent>
        )}
        <CardFooter className="justify-center pb-8 pt-0">
          <Link to="/login" className="text-sm font-medium text-slate-500 hover:text-blue-600">
            Kembali ke Login
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
