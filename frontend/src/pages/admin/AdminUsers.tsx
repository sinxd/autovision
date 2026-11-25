import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { confirmDialog, alertDialog, promptDialog } from "@/components/shared/ConfirmDialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MoreVertical, UserPlus, Mail, Phone, Loader2, Trash2, Edit, KeyRound, Eye, Star, Users as UsersIcon, ClipboardList, UserX, MapPin, FlaskConical } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useState, useEffect } from "react";
import { 
    DropdownMenu, 
    DropdownMenuContent, 
    DropdownMenuItem, 
    DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { formatTanggal } from "@/lib/utils";
import { passwordValid, PESAN_PASSWORD } from "@/lib/password";
import { normalisasiTelepon, teleponValid, PESAN_TELEPON } from "@/lib/telepon";
import SyaratPassword from "@/components/shared/SyaratPassword";
import { ProfilPenggunaDialog } from "@/components/shared/ProfilPenggunaDialog";

export default function AdminUsers() {
  const [activeTab, setActiveTab] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [users, setUsers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'customer',
    phone: ''
  , city_id: ''});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dialog "Lihat Profil" (komponen bersama, juga dipakai di halaman Chat admin)
  const [profilId, setProfilId] = useState<string | null>(null);

  const [cities, setCities] = useState<any[]>([]);
  useEffect(() => {
    api.get('/master/cities').then(r => setCities(r.data || [])).catch(() => setCities([]));
  }, []);

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const response = await api.get('/admin/users');
      setUsers(response.data);
    } catch (error) {
      toast.error("Gagal memuat daftar user.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleToggleStatus = async (id: string, user?: any) => {
    // Menonaktifkan akun memutus akses login, jadi butuh konfirmasi.
    // Mengaktifkan kembali tidak berbahaya, langsung saja.
    const sedangAktif = user?.is_active === 1 || user?.is_active === true;
    if (sedangAktif) {
      const ok = await confirmDialog({
        title: `Nonaktifkan ${user?.name || 'user'}?`,
        description: user?.role === 'inspector'
          ? "Inspektor ini tidak bisa login dan tidak bisa ditugaskan booking baru. Tugas yang sedang berjalan tidak ikut dibatalkan."
          : "User ini tidak bisa login sampai diaktifkan kembali.",
        confirmText: "Nonaktifkan",
        destructive: true,
      });
      if (!ok) return;
    }
    try {
        await api.put(`/admin/users/${id}/status`);
        toast.success("Status user diperbarui.");
        fetchUsers();
    } catch (error) {
        toast.error("Gagal memperbarui status.");
    }
  };

  // Akun penguji: hanya akun ini (dan admin) yang mendapat kelonggaran mode sandbox.
  const penguji = (u: any) => u.is_tester === 1 || u.is_tester === true;
  const handleTogglePenguji = async (user: any) => {
    const jadi = !penguji(user);
    if (jadi) {
      const ok = await confirmDialog({
        title: `Jadikan ${user.name} akun penguji?`,
        description: "Saat mode sandbox menyala, akun ini bisa booking hari ini, simulasi bayar, mulai inspeksi kapan saja, dan login tanpa kode email. Booking milik akun penguji hanya ditugaskan ke inspektor penguji.",
        confirmText: "Jadikan Penguji",
      });
      if (!ok) return;
    }
    try {
        const res = await api.put(`/admin/users/${user.id}/penguji`, { aktif: jadi });
        toast.success(res.data?.message || "Status akun penguji diperbarui.");
        fetchUsers();
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal mengubah akun penguji.");
    }
  };

  const handleDeleteUser = async (id: string) => {
    const ok = await confirmDialog({
      title: "Hapus User",
      description: "Apakah Anda yakin ingin menghapus user ini? Tindakan ini tidak bisa dibatalkan.",
      confirmText: "Hapus",
      destructive: true,
    });
    if (!ok) return;
    try {
        await api.delete(`/admin/users/${id}`);
        toast.success("User berhasil dihapus.");
        fetchUsers();
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal menghapus user.");
    }
  };

  const handleResetPassword = async (id: string, name: string) => {
    const input = await promptDialog({
      title: `Reset Password — ${name}`,
      description: "Ketik password baru (minimal 8 karakter, mengandung huruf, angka, dan karakter khusus), atau kosongkan untuk membuat password acak.",
      placeholder: "Password baru (opsional)",
      confirmText: "Reset Password",
    });
    if (input === null) return; // batal
    try {
      const res = await api.put(`/admin/users/${id}/reset-password`, { password: input.trim() });
      await alertDialog({
        title: `Password baru untuk ${name}`,
        description: `${res.data.password}\n\nBerikan ke user, dan minta segera menggantinya.`,
      });
      toast.success("Password berhasil direset.");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal reset password.");
    }
  };

  const handleOpenModal = (user?: any) => {
    if (user) {
        setEditingUser(user);
        setFormData({
            name: user.name,
            email: user.email,
            password: '', // Don't show password
            role: user.role,
            phone: user.phone || '',
            city_id: user.city_id ? String(user.city_id) : ''
        });
    } else {
        setEditingUser(null);
        setFormData({
            name: '',
            email: '',
            password: '',
            role: 'customer',
            phone: '',
            city_id: ''
        });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!editingUser || formData.password) && !passwordValid(formData.password)) {
        toast.error(PESAN_PASSWORD);
        return;
    }
    if (formData.phone.trim() !== "" && !teleponValid(formData.phone)) {
        toast.error(PESAN_TELEPON);
        return;
    }
    const data = { ...formData, phone: normalisasiTelepon(formData.phone) };
    setIsSubmitting(true);
    try {
        if (editingUser) {
            await api.put(`/admin/users/${editingUser.id}`, data);
            toast.success("User berhasil diperbarui.");
        } else {
            await api.post('/admin/users', data);
            toast.success("User berhasil ditambahkan.");
        }
        setIsModalOpen(false);
        fetchUsers();
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Gagal menyimpan data.");
    } finally {
        setIsSubmitting(false);
    }
  };

  // Akun admin tidak dikelola di sini — backend pun sudah mengecualikannya.
  const managedUsers = users.filter(u => u.role !== "admin");

  const jumlah = {
    customer: managedUsers.filter(u => u.role === "customer").length,
    inspector: managedUsers.filter(u => u.role === "inspector").length,
    nonaktif: managedUsers.filter(u => !u.is_active).length,
  };

  const aktif = (u: any) => u.is_active === 1 || u.is_active === true;

  const filteredUsers = managedUsers
    .filter(u => activeTab === "all" || u.role === activeTab)
    .filter(u => statusFilter === "all" || (statusFilter === "active" ? aktif(u) : !aktif(u)))
    // DataTable hanya mencari pada satu kolom, jadi nama & email digabung
    // ke satu field bantu agar kotak pencarian benar-benar mencakup keduanya.
    .map(u => ({ ...u, _cari: `${u.name || ""} ${u.email || ""}` }));

  // Kolom khusus inspektor (Kota Bertugas & Rating) hanya ditampilkan pada tab
  // Inspektor. Pada tab Semua/Customer kolom itu akan berisi tanda hubung untuk
  // sebagian besar baris, sehingga tabel terlihat kosong tanpa guna.
  const tampilkanKolomInspektor = activeTab === "inspector";

  const columns = [
    {
      header: "User",
      accessorKey: "name",
      cell: (user: any) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-9 w-9">
            <AvatarImage src={user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.name}`} />
            <AvatarFallback>{user.name.charAt(0)}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="font-semibold text-slate-800">{user.name}</span>
            <span className="text-xs text-slate-500 flex items-center gap-1">
                <Mail size={12} /> {user.email}
            </span>
          </div>
        </div>
      )
    },
    {
      header: "Nomor HP",
      accessorKey: "phone",
      cell: (user: any) => (
        <span className="text-sm flex items-center gap-1.5 text-slate-600">
            <Phone size={14} className="text-slate-400" /> {user.phone || '-'}
        </span>
      )
    },
    {
      header: "Role",
      accessorKey: "role",
      cell: (user: any) => (
        <div className="space-y-1">
          <Badge
              className={cn(
                  "font-bold py-0.5 border-none",
                  user.role === 'inspector' ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-700"
              )}
          >
              {user.role === 'inspector' ? 'Inspektor' : 'Customer'}
          </Badge>
          {penguji(user) && (
            <span className="flex w-fit items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-700">
              <FlaskConical size={11} /> Penguji
            </span>
          )}
          {/* Pada tab Semua/Customer kolom "Kota Bertugas" disembunyikan, sehingga
              asal kota inspektor ditampilkan ringkas di sini agar tetap terlihat. */}
          {!tampilkanKolomInspektor && user.role === 'inspector' && (
            user.city_name ? (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <MapPin size={11} className="text-blue-500" />{user.city_name}
              </span>
            ) : (
              <span className="block text-[11px] font-semibold text-amber-600">Kota belum ditentukan</span>
            )
          )}
        </div>
      )
    },
    ...(tampilkanKolomInspektor ? [{
      // Kota bertugas hanya relevan bagi inspektor.
      header: "Kota Bertugas",
      accessorKey: "city_name",
      cell: (user: any) => {
        if (user.role !== 'inspector') return <span className="text-slate-300">—</span>;
        return user.city_name
          ? <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700"><MapPin size={13} className="text-blue-500" />{user.city_name}</span>
          : <span className="text-xs font-semibold text-amber-600 bg-amber-50 border border-amber-100 px-2 py-1 rounded-md">Belum ditentukan</span>;
      }
    },
    {
      // avg_rating & review_count sudah dikirim backend.
      header: "Rating",
      accessorKey: "avg_rating",
      cell: (user: any) => (
        user.role !== 'inspector' ? (
          <span className="text-sm text-slate-300">&mdash;</span>
        ) : user.avg_rating ? (
          <span className="flex items-center gap-1.5 text-sm">
            <Star size={14} className="text-amber-500" fill="currentColor" />
            <span className="font-bold text-slate-800">{user.avg_rating}</span>
            <span className="text-xs text-slate-400">({user.review_count})</span>
          </span>
        ) : (
          <span className="text-xs text-slate-400">Belum ada ulasan</span>
        )
      )
    }] : []),
    {
      header: "Bergabung",
      accessorKey: "created_at",
      cell: (user: any) => (
        <span className="text-sm text-slate-600 whitespace-nowrap">{formatTanggal(user.created_at)}</span>
      )
    },
    {
      header: "Status",
      accessorKey: "is_active",
      cell: (user: any) => (
        <div className="flex items-center gap-2">
            <Switch
                checked={aktif(user)}
                onCheckedChange={() => handleToggleStatus(user.id, user)}
            />
            <span className={cn("text-xs font-bold", aktif(user) ? "text-green-600" : "text-slate-400")}>
                {aktif(user) ? 'Aktif' : 'Nonaktif'}
            </span>
        </div>
      )
    },
    {
      header: "Aksi",
      accessorKey: "id",
      cell: (user: any) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                    <MoreVertical size={16} />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setProfilId(user.id)}>
                    <Eye size={14} className="mr-2" /> Lihat Profil
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleOpenModal(user)}>
                    <Edit size={14} className="mr-2" /> Edit Profil
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleResetPassword(user.id, user.name)}>
                    <KeyRound size={14} className="mr-2" /> Reset Password
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleTogglePenguji(user)}>
                    <FlaskConical size={14} className="mr-2" /> {penguji(user) ? 'Lepas Akun Penguji' : 'Jadikan Akun Penguji'}
                </DropdownMenuItem>
                <DropdownMenuItem className="text-red-600" onClick={() => handleDeleteUser(user.id)}>
                    <Trash2 size={14} className="mr-2" /> Hapus Akun
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
      )
    }
  ];

  return (
    <AdminLayout>
      <PageHeader
        title="Manajemen User"
        subtitle="Kelola customer dan tim inspektor Anda."
        actions={
            <Button className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800" onClick={() => handleOpenModal()}>
                <UserPlus size={18} className="mr-2" /> Tambah User
            </Button>
        }
      />

      {/* Ringkasan: jawaban atas pertanyaan pertama admin tiap membuka halaman ini */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6">
        {[
          { label: "Customer", value: jumlah.customer, icon: UsersIcon, warna: "text-slate-700 bg-slate-100" },
          { label: "Inspektor", value: jumlah.inspector, icon: ClipboardList, warna: "text-blue-700 bg-blue-100" },
          { label: "Akun nonaktif", value: jumlah.nonaktif, icon: UserX, warna: "text-amber-700 bg-amber-100" },
        ].map((k) => (
          <Card key={k.label} className="border-none shadow-sm rounded-2xl">
            <CardContent className="p-3 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
              <div className={cn("h-9 w-9 sm:h-11 sm:w-11 rounded-xl flex items-center justify-center shrink-0", k.warna)}>
                <k.icon size={20} />
              </div>
              <div>
                <p className="text-2xl font-black text-slate-900 leading-none">{isLoading ? "\u2013" : k.value}</p>
                <p className="text-xs text-slate-500 mt-1">{k.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); }}>
            <TabsList className="bg-white border p-1 rounded-xl shadow-sm">
                <TabsTrigger value="all" className="rounded-lg data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600">
                    Semua ({jumlah.customer + jumlah.inspector})
                </TabsTrigger>
                <TabsTrigger value="customer" className="rounded-lg data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600">
                    Customer ({jumlah.customer})
                </TabsTrigger>
                <TabsTrigger value="inspector" className="rounded-lg data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600">
                    Inspektor ({jumlah.inspector})
                </TabsTrigger>
            </TabsList>
        </Tabs>

        <div className="flex gap-1 bg-white border p-1 rounded-xl shadow-sm">
            {([["all", "Semua status"], ["active", "Aktif"], ["inactive", "Nonaktif"]] as const).map(([k, l]) => (
                <button
                    key={k}
                    onClick={() => setStatusFilter(k)}
                    className={cn(
                        "px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
                        statusFilter === k ? "bg-blue-50 text-blue-600" : "text-slate-500 hover:bg-slate-50"
                    )}
                >
                    {l}
                </button>
            ))}
        </div>
      </div>

      {/* key memaksa DataTable mereset halaman saat filter berubah — tanpa ini
          pindah tab sambil berada di halaman 3 menampilkan tabel kosong. */}
      <DataTable
          key={`${activeTab}-${statusFilter}`}
          columns={columns}
          data={filteredUsers}
          searchPlaceholder="Cari nama atau email..."
          searchKey="_cari"
          isLoading={isLoading}
      />

      {/* User Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{editingUser ? 'Edit User' : 'Tambah User Baru'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 py-4" autoComplete="off">
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2 col-span-2">
                        <Label htmlFor="name">Nama Lengkap</Label>
                        <Input 
                            id="name" 
                            value={formData.name} 
                            onChange={e => setFormData({...formData, name: e.target.value})}
                            required 
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="email">Email</Label>
                        <Input 
                            id="email" 
                            type="email" 
                            value={formData.email} 
                            onChange={e => setFormData({...formData, email: e.target.value})}
                            autoComplete="off"
                            required 
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="phone">Nomor HP</Label>
                        <Input 
                            id="phone" type="tel" inputMode="tel" placeholder="081234567890"
                            value={formData.phone} 
                            onChange={e => setFormData({...formData, phone: e.target.value})}
                        />
                        {formData.phone.trim() !== "" && !teleponValid(formData.phone) && <p className="text-xs text-red-500 font-medium">{PESAN_TELEPON}</p>}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="role">Role</Label>
                        <Select 
                            value={formData.role} 
                            onValueChange={val => setFormData({...formData, role: val})}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Pilih Role">
                                    {({ customer: 'Customer', inspector: 'Inspektor' } as Record<string, string>)[formData.role] || 'Pilih Role'}
                                </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="customer">Customer</SelectItem>
                                <SelectItem value="inspector">Inspektor</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    {/* Kota bertugas hanya relevan untuk inspektor. Inspektor hanya
                        dapat ditugaskan pada booking di kota yang sama. */}
                    {formData.role === 'inspector' && (
                        <div className="space-y-2">
                            <Label htmlFor="city">Kota Bertugas</Label>
                            <Select
                                value={formData.city_id}
                                onValueChange={val => setFormData({ ...formData, city_id: val })}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Pilih Kota">
                                        {cities.find((c: any) => String(c.id) === String(formData.city_id))?.name || 'Pilih Kota'}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent align="start" alignItemWithTrigger={false}>
                                    {cities.map((c: any) => (
                                        <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="text-[11px] text-slate-400">
                                Inspektor hanya bisa ditugaskan pada inspeksi di kota ini.
                                Dikosongkan = bisa ditugaskan ke kota mana pun.
                            </p>
                        </div>
                    )}
                    <div className="space-y-2">
                        <Label htmlFor="password">{editingUser ? 'Password Baru (Kosongkan jika tidak diubah)' : 'Password'}</Label>
                        <Input 
                            id="password" 
                            type="password" 
                            value={formData.password} 
                            onChange={e => setFormData({...formData, password: e.target.value})}
                            autoComplete="new-password"
                            required={!editingUser}
                        />
                        {(!editingUser || formData.password) && <SyaratPassword password={formData.password} />}
                    </div>
                </div>
                <DialogFooter className="pt-4">
                    <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Batal</Button>
                    <Button type="submit" className="bg-blue-600" disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {editingUser ? 'Simpan Perubahan' : 'Tambah User'}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

      {/* ── Dialog Lihat Profil (customer & inspector) ── */}
      <ProfilPenggunaDialog userId={profilId} lengkap onClose={() => setProfilId(null)} />
    </AdminLayout>
  );
}
