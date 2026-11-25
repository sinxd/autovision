import React, { useState, useEffect, useRef } from "react";
import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Save, KeyRound, Loader2, FlaskConical } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useSandbox } from "@/context/SandboxContext";
import { toast } from "sonner";
import api from "@/lib/api";
import { passwordValid, PESAN_PASSWORD } from "@/lib/password";
import { normalisasiTelepon, teleponValid, PESAN_TELEPON } from "@/lib/telepon";
import SyaratPassword from "@/components/shared/SyaratPassword";
import { PotongFotoDialog } from "@/components/shared/PotongFotoDialog";
import { Pengaturan2FA } from "@/components/shared/Pengaturan2FA";
import { PengaturanNotifikasi } from "@/components/shared/PengaturanNotifikasi";

export default function AdminProfile() {
  const { user, updateUser } = useAuth();
  const { sandbox, setSandbox } = useSandbox();
  const [savingSandbox, setSavingSandbox] = useState(false);

  const toggleSandbox = async (aktif: boolean) => {
    setSavingSandbox(true);
    try {
      await setSandbox(aktif);
      toast.success(aktif
        ? "Mode sandbox menyala untuk akun penguji: booking hari ini, mulai inspeksi kapan saja, simulasi bayar, dan tanpa kode email."
        : "Mode sandbox dimatikan. Aturan normal berlaku kembali.");
    } catch (e: any) {
      toast.error(e.response?.data?.message || "Gagal mengubah mode sandbox.");
    } finally {
      setSavingSandbox(false);
    }
  };
  const [isSubmittingProfile, setIsSubmittingProfile] = useState(false);
  const [isSubmittingPass, setIsSubmittingPass] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  // Foto yang baru dipilih, menunggu dipotong (lihat PotongFotoDialog)
  const [fotoBaru, setFotoBaru] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [profileData, setProfileData] = useState({
    name: "",
    phone: "",
    avatar: ""
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });

  useEffect(() => {
    if (user) {
        setProfileData({
            name: user.name || "",
            phone: user.phone || "",
            avatar: user.avatar || ""
        });
    }
  }, [user]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // agar foto yang sama bisa dipilih lagi
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
        return toast.error("File harus berupa gambar.");
    }
    setFotoBaru(file);
  };

  const unggahAvatar = async (file: File) => {
    setIsUploading(true);
    const formData = new FormData();
    formData.append('avatar', file);

    try {
        const res = await api.post('/auth/upload-avatar', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        setProfileData(prev => ({ ...prev, avatar: res.data.url }));
        toast.success("Gambar berhasil dipilih. Klik 'Simpan Perubahan' untuk menetapkan.");
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal mengupload gambar.");
    } finally {
        setIsUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teleponValid(profileData.phone)) { toast.error(PESAN_TELEPON); return; }
    setIsSubmittingProfile(true);
    try {
      const res = await api.put('/auth/profile', { ...profileData, phone: normalisasiTelepon(profileData.phone) });
      updateUser({ ...user!, ...res.data, token: user?.token });
      toast.success("Profil berhasil diperbarui!");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal memperbarui profil.");
    } finally {
      setIsSubmittingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordValid(passwordData.newPassword)) {
        return toast.error(PESAN_PASSWORD);
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
        return toast.error("Konfirmasi password baru tidak cocok.");
    }

    setIsSubmittingPass(true);
    try {
      await api.put('/auth/password', {
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword
      });
      toast.success("Password berhasil diubah!");
      setPasswordData({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mengubah password.");
    } finally {
      setIsSubmittingPass(false);
    }
  };

  return (
    <AdminLayout>
      <PageHeader 
        title="Profil & Keamanan" 
        subtitle="Kelola informasi akun dan pengaturan keamanan Anda."
      />

      <div className="max-w-4xl space-y-8">
            <Card className="border-none shadow-sm">
                <CardHeader>
                    <CardTitle>Data Pribadi</CardTitle>
                    <CardDescription>Informasi nama dan kontak administrator.</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSaveProfile} className="space-y-6">
                        <div className="flex flex-col sm:flex-row items-center gap-6 pb-4">
                            <div className="relative group">
                                <Avatar className="h-24 w-24 border-4 border-slate-100">
                                    <AvatarImage src={profileData.avatar} />
                                    <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <button 
                                    type="button" 
                                    disabled={isUploading}
                                    onClick={() => fileInputRef.current?.click()}
                                    className="absolute bottom-0 right-0 bg-blue-600 text-white p-2 rounded-full shadow-lg hover:bg-blue-700 transition-colors disabled:bg-slate-400"
                                >
                                    {isUploading ? <Loader2 className="animate-spin" size={16} /> : <Camera size={16} />}
                                </button>
                                <input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    className="hidden" 
                                    accept="image/*"
                                    onChange={handleFileSelect}
                                />
                            </div>
                            <div className="text-center sm:text-left">
                                <h4 className="font-bold text-lg text-slate-900">{user?.name}</h4>
                                <p className="text-slate-500 uppercase text-xs font-bold tracking-widest">{user?.role}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="name">Nama Lengkap</Label>
                                <Input 
                                    id="name" 
                                    value={profileData.name} 
                                    onChange={e => setProfileData({...profileData, name: e.target.value})}
                                    required 
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="email">Email</Label>
                                <Input id="email" value={user?.email} disabled className="bg-slate-50" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="phone">Nomor HP</Label>
                                <Input 
                                    id="phone" type="tel" inputMode="tel" placeholder="081234567890"
                                    value={profileData.phone} 
                                    onChange={e => setProfileData({...profileData, phone: e.target.value})}
                                    required 
                                />
                                {profileData.phone.trim() !== "" && !teleponValid(profileData.phone) && <p className="text-xs text-red-500 font-medium">{PESAN_TELEPON}</p>}
                            </div>
                        </div>

                        <Button type="submit" className="bg-blue-600 px-8 py-6 h-auto" disabled={isSubmittingProfile || isUploading}>
                            {isSubmittingProfile ? <Loader2 className="mr-2 animate-spin" size={18} /> : <Save size={18} className="mr-2" />}
                            Simpan Perubahan
                        </Button>
                    </form>
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm">
                <CardHeader>
                    <CardTitle>Ubah Password</CardTitle>
                    <CardDescription>Gunakan password yang kuat untuk keamanan akun Anda.</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSavePassword} className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="old-pass">Password Lama</Label>
                                <Input 
                                    id="old-pass" 
                                    type="password" 
                                    placeholder="••••••••" 
                                    value={passwordData.currentPassword}
                                    onChange={e => setPasswordData({...passwordData, currentPassword: e.target.value})}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="new-pass">Password Baru</Label>
                                <Input 
                                    id="new-pass" 
                                    type="password" 
                                    placeholder="••••••••" 
                                    value={passwordData.newPassword}
                                    onChange={e => setPasswordData({...passwordData, newPassword: e.target.value})}
                                    required
                                />
                                <SyaratPassword password={passwordData.newPassword} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="confirm-pass">Konfirmasi Password Baru</Label>
                                <Input 
                                    id="confirm-pass" 
                                    type="password" 
                                    placeholder="••••••••" 
                                    value={passwordData.confirmPassword}
                                    onChange={e => setPasswordData({...passwordData, confirmPassword: e.target.value})}
                                    required
                                />
                            </div>
                        </div>
                        <Button type="submit" variant="outline" className="px-8 py-6 h-auto border-slate-200" disabled={isSubmittingPass}>
                            {isSubmittingPass ? <Loader2 className="mr-2 animate-spin" size={18} /> : <KeyRound size={18} className="mr-2" />}
                            Ganti Password
                        </Button>
                    </form>
                </CardContent>
            </Card>

            <Pengaturan2FA />
            <PengaturanNotifikasi />

            {/* Mode Sandbox: untuk uji coba & demo, sengaja tidak ditaruh di dashboard */}
            <Card className={`border-none shadow-sm ${sandbox ? "ring-1 ring-amber-200 bg-amber-50/40" : ""}`}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <FlaskConical size={18} className={sandbox ? "text-amber-600" : "text-slate-400"} /> Mode Pengujian (Sandbox)
                    </CardTitle>
                    <CardDescription>
                        Untuk uji coba dan demo, khusus admin dan akun yang ditandai "Akun Penguji" di Manajemen User:
                        booking bisa untuk hari ini, inspeksi bisa dimulai kapan saja, pembayaran bisa disimulasikan
                        tanpa Midtrans, dan kode verifikasi email (login 2FA, pencairan dana, ganti rekening) dilewati.
                        User lain tetap memakai aturan normal dan tidak melihat apa pun. Matikan kembali setelah selesai.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
                        <div className="leading-tight">
                            <p className="font-bold text-slate-700">{sandbox ? "Menyala" : "Mati"}</p>
                            <p className="text-xs text-slate-500">{sandbox ? "Kelonggaran aktif untuk akun penguji" : "Aturan normal berlaku"}</p>
                        </div>
                        <Switch checked={sandbox} disabled={savingSandbox} onCheckedChange={(v: boolean) => toggleSandbox(v)} />
                    </div>
                </CardContent>
            </Card>
      </div>
      <PotongFotoDialog file={fotoBaru} onBatal={() => setFotoBaru(null)}
        onSelesai={(f) => { setFotoBaru(null); unggahAvatar(f); }} />
    </AdminLayout>
  );
}
