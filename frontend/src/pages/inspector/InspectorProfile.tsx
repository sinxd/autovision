import React, { useState, useEffect } from "react";
import InspectorLayout from "@/components/layout/InspectorLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Save, KeyRound, Loader2, BadgeCheck } from "lucide-react";
import { toast } from "sonner";
import api, { getFileUrl } from "@/lib/api";
import { normalisasiTelepon, teleponValid, PESAN_TELEPON } from "@/lib/telepon";
import { PotongFotoDialog } from "@/components/shared/PotongFotoDialog";
import { passwordValid, PESAN_PASSWORD } from "@/lib/password";
import SyaratPassword from "@/components/shared/SyaratPassword";
import { Pengaturan2FA } from "@/components/shared/Pengaturan2FA";
import { PengaturanNotifikasi } from "@/components/shared/PengaturanNotifikasi";

export default function InspectorProfile() {
  const { user, updateUser } = useAuth();
  const [loading, setLoading] = useState(false);
  // Foto yang baru dipilih, menunggu dipotong (lihat PotongFotoDialog)
  const [fotoBaru, setFotoBaru] = useState<File | null>(null);
  const [passwordData, setPasswordData] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    avatar: ""
  });

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || "",
        phone: user.phone || "",
        avatar: user.avatar || ""
      });
    }
  }, [user]);

  const handleUploadAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // agar foto yang sama bisa dipilih lagi
    if (file) setFotoBaru(file);
  };

  const unggahAvatar = async (file: File) => {
    const uploadData = new FormData();
    uploadData.append('avatar', file);

    setLoading(true);
    try {
      const res = await api.post('/auth/upload-avatar', uploadData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      // The backend might return full URL or path. Assuming path or handling both.
      const url = res.data.filePath || res.data.url;
      setFormData(prev => ({ ...prev, avatar: url }));
      toast.success("Foto berhasil diunggah!");
    } catch (error: any) {
      toast.error("Gagal mengunggah foto.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.phone.trim() !== "" && !teleponValid(formData.phone)) return toast.error(PESAN_TELEPON);
    setLoading(true);
    try {
      const res = await api.put('/auth/profile', {
        name: formData.name,
        phone: normalisasiTelepon(formData.phone),
        avatar: formData.avatar
      });
      updateUser({ ...user, ...res.data });
      toast.success("Profil teknisi berhasil diperbarui!");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal memperbarui profil.");
    } finally {
      setLoading(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordValid(passwordData.newPassword)) return toast.error(PESAN_PASSWORD);
    if (passwordData.newPassword !== passwordData.confirmPassword) return toast.error("Konfirmasi password baru tidak cocok!");
    setIsUpdatingPassword(true);
    try {
      await api.put("/auth/password", {
        currentPassword: passwordData.currentPassword,
        newPassword: passwordData.newPassword,
      });
      toast.success("Password berhasil diubah!");
      setPasswordData({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mengubah password");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <InspectorLayout>
      <PageHeader
        title="Profil Teknisi"
        subtitle="Kelola identitas profesional dan informasi dasar Anda."
      />

      <div className="max-w-4xl mx-auto space-y-8">
        <Card className="border-none shadow-xl shadow-slate-200/50 rounded-3xl overflow-hidden">
          <CardHeader className="bg-slate-50/50 border-b p-8">
            <CardTitle className="text-xl">Identitas Profesional</CardTitle>
            <CardDescription>Informasi ini akan muncul pada laporan digital konsumen.</CardDescription>
          </CardHeader>
          <CardContent className="p-8">
            <form onSubmit={handleSaveProfile} className="space-y-8">
              <div className="flex flex-col sm:flex-row items-center gap-10">
                <div className="relative group">
                  <Avatar className="h-32 w-32 ring-8 ring-slate-50 shadow-2xl transition-transform group-hover:scale-105 duration-500">
                    <AvatarImage src={formData.avatar ? getFileUrl(formData.avatar) : ""} />
                    <AvatarFallback className="text-2xl bg-blue-600 text-white font-black">{formData.name?.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <label className="absolute bottom-1 right-1 bg-blue-600 text-white p-3 rounded-2xl shadow-xl border-4 border-white hover:bg-blue-700 transition-all hover:rotate-12 cursor-pointer">
                    <Camera size={20} />
                    <input type="file" className="hidden" onChange={handleUploadAvatar} accept="image/*" />
                  </label>
                </div>
                <div className="text-center sm:text-left space-y-2">
                  <div className="flex items-center gap-2 justify-center sm:justify-start">
                    <h4 className="font-black text-3xl text-slate-900">{formData.name}</h4>
                    <BadgeCheck className="text-blue-600" size={28} />
                  </div>
                  <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">Inspektor AutoVision</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <Label className="text-xs font-black text-slate-400 uppercase tracking-widest">Nama Lengkap Profesi</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    className="py-7 rounded-2xl bg-slate-50 border-none font-bold text-lg"
                  />
                </div>
                <div className="space-y-3">
                  <Label className="text-xs font-black text-slate-400 uppercase tracking-widest">Email Kerja</Label>
                  <Input value={user?.email} disabled className="py-7 rounded-2xl bg-slate-100 border-none text-slate-500 font-medium" />
                </div>
                <div className="space-y-3 md:col-span-2">
                  <Label className="text-xs font-black text-slate-400 uppercase tracking-widest">Nomor HP / WhatsApp Kerja</Label>
                  <Input
                    type="tel" inputMode="tel" placeholder="081234567890"
                    value={formData.phone}
                    onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                    className="py-7 rounded-2xl bg-slate-50 border-none font-bold text-lg"
                  />
                  {formData.phone.trim() !== "" && !teleponValid(formData.phone) && <p className="text-xs text-red-500 font-medium">{PESAN_TELEPON}</p>}
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="bg-slate-900 hover:bg-black px-12 py-7 h-auto rounded-2xl font-black text-lg transition-transform active:scale-95 shadow-xl shadow-slate-200"
              >
                {loading ? <Loader2 className="animate-spin mr-2" /> : <Save className="mr-2" />}
                Simpan Perubahan
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-none shadow-xl shadow-slate-200/50 rounded-3xl overflow-hidden">
          <CardHeader className="bg-slate-50/50 border-b p-8">
            <CardTitle className="text-xl">Keamanan Akun</CardTitle>
            <CardDescription>Update password dashboard teknisi Anda.</CardDescription>
          </CardHeader>
          <CardContent className="p-8">
            <form onSubmit={handleSavePassword} className="space-y-6">
              <div className="space-y-3">
                <Label className="text-xs font-black text-slate-400 uppercase tracking-widest">Password Saat Ini</Label>
                <Input type="password" placeholder="••••••••" className="py-7 rounded-2xl bg-slate-50 border-none" required
                  value={passwordData.currentPassword} onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <Label className="text-xs font-black text-slate-400 uppercase tracking-widest">Password Baru</Label>
                  <Input type="password" placeholder="••••••••" className="py-7 rounded-2xl bg-slate-50 border-none" required
                    value={passwordData.newPassword} onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })} />
                  <SyaratPassword password={passwordData.newPassword} />
                </div>
                <div className="space-y-3">
                  <Label className="text-xs font-black text-slate-400 uppercase tracking-widest">Konfirmasi Password Baru</Label>
                  <Input type="password" placeholder="••••••••" className="py-7 rounded-2xl bg-slate-50 border-none" required
                    value={passwordData.confirmPassword} onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })} />
                </div>
              </div>
              <Button type="submit" variant="outline" disabled={isUpdatingPassword} className="px-12 py-7 h-auto rounded-2xl font-black border-2 border-slate-100 hover:bg-slate-50 transition-all uppercase tracking-widest text-xs">
                {isUpdatingPassword ? <><Loader2 className="mr-2 animate-spin" size={16} /> Memperbarui...</> : "Update Password"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Pengaturan2FA className="shadow-xl shadow-slate-200/50 rounded-3xl overflow-hidden"
          headerClassName="bg-slate-50/50 border-b p-8" contentClassName="p-8" />

        <PengaturanNotifikasi className="shadow-xl shadow-slate-200/50 rounded-3xl overflow-hidden"
          headerClassName="bg-slate-50/50 border-b p-8" contentClassName="p-8" />
      </div>
      <PotongFotoDialog file={fotoBaru} onBatal={() => setFotoBaru(null)}
        onSelesai={(f) => { setFotoBaru(null); unggahAvatar(f); }} />
    </InspectorLayout>
  );
}
