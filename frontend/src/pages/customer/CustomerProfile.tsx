import React, { useState, useRef } from "react";
import CustomerLayout from "@/components/layout/CustomerLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Save, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { passwordValid, PESAN_PASSWORD } from "@/lib/password";
import { normalisasiTelepon, teleponValid, PESAN_TELEPON } from "@/lib/telepon";
import SyaratPassword from "@/components/shared/SyaratPassword";
import { Pengaturan2FA } from "@/components/shared/Pengaturan2FA";
import { PengaturanNotifikasi } from "@/components/shared/PengaturanNotifikasi";
import { PotongFotoDialog } from "@/components/shared/PotongFotoDialog";

export default function CustomerProfile() {
  const { user, updateUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [profileData, setProfileData] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    avatar: user?.avatar || ""
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });

  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  // Foto yang baru dipilih, menunggu dipotong (lihat PotongFotoDialog)
  const [fotoBaru, setFotoBaru] = useState<File | null>(null);

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // agar foto yang sama bisa dipilih lagi
    if (file) setFotoBaru(file);
  };

  const unggahAvatar = async (file: File) => {
    const formData = new FormData();
    formData.append("avatar", file);

    setIsUploading(true);
    try {
        const response = await api.post("/auth/upload-avatar", formData, {
            headers: { "Content-Type": "multipart/form-data" }
        });
        const avatarUrl = response.data.url;
        setProfileData(prev => ({ ...prev, avatar: avatarUrl }));
        toast.success("Foto profil berhasil diunggah!");
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal mengunggah foto profil");
    } finally {
        setIsUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileData.phone.trim() !== "" && !teleponValid(profileData.phone)) return toast.error(PESAN_TELEPON);
    setIsUpdatingProfile(true);
    try {
        const response = await api.put("/auth/profile", { ...profileData, phone: normalisasiTelepon(profileData.phone) });
        updateUser({ ...user!, ...response.data });
        toast.success("Profil berhasil diperbarui!");
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal memperbarui profil");
    } finally {
        setIsUpdatingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordValid(passwordData.newPassword)) {
        return toast.error(PESAN_PASSWORD);
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
        return toast.error("Konfirmasi password baru tidak cocok!");
    }

    setIsUpdatingPassword(true);
    try {
        await api.put("/auth/password", {
            currentPassword: passwordData.currentPassword,
            newPassword: passwordData.newPassword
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
    <CustomerLayout>
      <PageHeader 
        title="Pengaturan Profil" 
        subtitle="Sesuaikan informasi akun dan preferensi keamanan Anda."
      />

      <div className="max-w-4xl mx-auto space-y-8">
            <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                <CardHeader className="bg-slate-50/50 border-b">
                    <CardTitle>Data Akun</CardTitle>
                    <CardDescription>Informasi yang digunakan untuk verifikasi booking.</CardDescription>
                </CardHeader>
                <CardContent className="p-8">
                    <form onSubmit={handleSaveProfile} className="space-y-8">
                        <div className="flex flex-col sm:flex-row items-center gap-8">
                            <div className="relative group cursor-pointer" onClick={handleAvatarClick}>
                                <Avatar className="h-28 w-28 ring-4 ring-white shadow-xl shadow-slate-200 transition-opacity group-hover:opacity-80">
                                    <AvatarImage src={profileData.avatar || user?.avatar} />
                                    <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Camera size={24} className="text-white" />
                                </div>
                                <div className="absolute bottom-1 right-1 bg-blue-600 text-white p-2.5 rounded-full shadow-lg border-4 border-white">
                                    {isUploading ? <Loader2 className="animate-spin" size={18} /> : <Camera size={18} />}
                                </div>
                                <input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    className="hidden" 
                                    accept="image/*" 
                                    onChange={handleAvatarChange} 
                                />
                            </div>
                            <div className="text-center sm:text-left space-y-1">
                                <h4 className="font-bold text-2xl text-slate-900">{user?.name}</h4>
                                <p className="text-slate-500 font-medium capitalize">{user?.role} Account</p>
                                <p className="text-[10px] font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full inline-block uppercase tracking-widest mt-2">Verified Member</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label className="text-sm font-bold text-slate-700">Nama Lengkap</Label>
                                <Input 
                                    value={profileData.name} 
                                    onChange={(e) => setProfileData(prev => ({ ...prev, name: e.target.value }))}
                                    className="py-6 rounded-xl bg-slate-50/50 border-slate-100 focus:bg-white transition-all" 
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-sm font-bold text-slate-700">Nomor Telepon</Label>
                                <Input 
                                    type="tel" inputMode="tel" placeholder="081234567890"
                                    value={profileData.phone} 
                                    onChange={(e) => setProfileData(prev => ({ ...prev, phone: e.target.value }))}
                                    className="py-6 rounded-xl bg-slate-50/50 border-slate-100 focus:bg-white transition-all" 
                                />
                                {profileData.phone.trim() !== "" && !teleponValid(profileData.phone) && <p className="text-xs text-red-500 font-medium">{PESAN_TELEPON}</p>}
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <Label className="text-sm font-bold text-slate-700">Email Utama</Label>
                                <Input value={user?.email} disabled className="py-6 rounded-xl bg-slate-100 border-none text-slate-500" />
                            </div>
                        </div>

                        <Button 
                            type="submit"
                            disabled={isUpdatingProfile}
                            className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 px-10 py-6 h-auto rounded-xl font-bold shadow-lg shadow-blue-200"
                        >
                            {isUpdatingProfile ? (
                                <><Loader2 className="mr-2 animate-spin" size={18} /> Menyimpan...</>
                            ) : (
                                <><Save size={18} className="mr-2" /> Simpan Perubahan</>
                            )}
                        </Button>
                    </form>
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm rounded-2xl overflow-hidden">
                <CardHeader className="bg-slate-50/50 border-b">
                    <CardTitle>Ubah Keamanan</CardTitle>
                    <CardDescription>Update password Anda secara berkala untuk menjaga keamanan data.</CardDescription>
                </CardHeader>
                <CardContent className="p-8">
                    <form onSubmit={handleSavePassword} className="space-y-6">
                        <div className="grid grid-cols-1 gap-6">
                            <div className="space-y-2">
                                <Label className="text-sm font-bold text-slate-700">Password Saat Ini</Label>
                                <Input 
                                    type="password" 
                                    placeholder="••••••••" 
                                    value={passwordData.currentPassword}
                                    onChange={(e) => setPasswordData(prev => ({ ...prev, currentPassword: e.target.value }))}
                                    className="py-6 rounded-xl bg-slate-50/50" 
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <Label className="text-sm font-bold text-slate-700">Password Baru</Label>
                                    <Input 
                                        type="password" 
                                        placeholder="••••••••" 
                                        value={passwordData.newPassword}
                                        onChange={(e) => setPasswordData(prev => ({ ...prev, newPassword: e.target.value }))}
                                        className="py-6 rounded-xl bg-slate-50/50" 
                                    />
                                    <SyaratPassword password={passwordData.newPassword} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-sm font-bold text-slate-700">Konfirmasi Password Baru</Label>
                                    <Input 
                                        type="password" 
                                        placeholder="••••••••" 
                                        value={passwordData.confirmPassword}
                                        onChange={(e) => setPasswordData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                                        className="py-6 rounded-xl bg-slate-50/50" 
                                    />
                                </div>
                            </div>
                        </div>
                        <Button 
                            type="submit"
                            disabled={isUpdatingPassword}
                            variant="outline" 
                            className="px-10 py-6 h-auto rounded-xl font-bold border-slate-200 hover:bg-slate-50"
                        >
                             {isUpdatingPassword ? (
                                <><Loader2 className="mr-2 animate-spin" size={18} /> Memperbarui...</>
                             ) : (
                                <><KeyRound size={18} className="mr-2 text-slate-400" /> Update Password</>
                             )}
                        </Button>
                    </form>
                </CardContent>
            </Card>

            <Pengaturan2FA className="rounded-2xl overflow-hidden" headerClassName="bg-slate-50/50 border-b" contentClassName="p-8" />
            <PengaturanNotifikasi className="rounded-2xl overflow-hidden" headerClassName="bg-slate-50/50 border-b" contentClassName="p-8" />
      </div>
      <PotongFotoDialog file={fotoBaru} onBatal={() => setFotoBaru(null)}
        onSelesai={(f) => { setFotoBaru(null); unggahAvatar(f); }} />
    </CustomerLayout>
  );
}
