import { useState, useEffect, useRef} from "react";
import CustomerLayout from "@/components/layout/CustomerLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select";
import {
    CheckCircle2,
    ChevronRight,
    ChevronLeft,
    Car,
    User,
    MapPin,
    ShieldCheck,
    Loader2
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSandbox } from "@/context/SandboxContext";
import { useNotifications } from "@/context/NotificationContext";
import { cn, formatTanggal } from "@/lib/utils";
import { normalisasiTelepon, teleponValid, PESAN_TELEPON } from "@/lib/telepon";
import { InputTanggal } from "@/components/shared/InputTanggal";
import { gulirKeAtasHalaman } from "@/lib/gulir";
import PublicNavbar from "@/components/layout/PublicNavbar";
import LocationPicker from "@/components/shared/LocationPicker";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { RupiahInput } from "@/components/shared/RupiahInput";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TERMS_INTRO, TERMS_SECTIONS } from "@/data/termsContent";
import * as masterService from "@/lib/masterService";
import api from "@/lib/api";

export default function CustomerNewBooking() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [step, setStep] = useState(1);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [agreeInspect, setAgreeInspect] = useState(false);
    const [agreeTerms, setAgreeTerms] = useState(false);
    const [termsOpen, setTermsOpen] = useState(false);

    // Data from API
    const [cities, setCities] = useState<any[]>([]);

    // Tanggal hari ini dalam format YYYY-MM-DD (untuk batas minimal input tanggal)
    const todayStr = (() => {
        const d = new Date();
        const offset = d.getTimezoneOffset();
        const local = new Date(d.getTime() - offset * 60 * 1000);
        return local.toISOString().split("T")[0];
    })();
    // Tanggal inspeksi paling cepat BESOK (tidak boleh hari yang sama).
    // Mode sandbox (uji coba): hari ini juga boleh.
    const { sandbox } = useSandbox();
    const besokStr = (() => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        const offset = d.getTimezoneOffset();
        const local = new Date(d.getTime() - offset * 60 * 1000);
        return local.toISOString().split("T")[0];
    })();
    const minDateStr = sandbox ? todayStr : besokStr;

    // Form State
    const [formData, setFormData] = useState({
        fullName: user?.name || "",
        phone: user?.phone || "",
        email: user?.email || "",
        city_id: "",
        vehicle_type: "mobil",
        category_id: "",
        platWilayah: "",
        platAngka: "",
        platSeri: "",
        address: "",
        latitude: null as number | null,
        longitude: null as number | null,
        inspectionDate: "",
        inspectionTime: "09:00",
        attendInspection: "no",
        specialRequest: "",
        askingPrice: 0
    });

    // ── Bantuan pemilihan paket ───────────────────────────────────────────
    // Banyak customer tidak tahu mobilnya tergolong SUV, MPV, LCGC, dsb.
    // Daftar model di bawah memetakan nama mobil -> paket yang sesuai, sehingga
    // customer cukup mencari nama mobilnya dan paket dipilihkan otomatis.
    // Ref untuk perpindahan fokus otomatis antar bagian plat nomor
    const angkaRef = useRef<HTMLInputElement>(null);
    const seriRef = useRef<HTMLInputElement>(null);

    const [modelDir, setModelDir] = useState<any[]>([]);
    const [cariModel, setCariModel] = useState("");
    const [bukaBantuan, setBukaBantuan] = useState(false);

    useEffect(() => {
        api.get("/master/models-directory", { params: { vehicle_type: formData.vehicle_type } })
            .then((r) => setModelDir(r.data || []))
            .catch(() => setModelDir([]));
    }, [formData.vehicle_type]);

    const hasilCari = (() => {
        const q = cariModel.trim().toLowerCase();
        if (q.length < 2) return [];
        return modelDir
            .filter((m: any) =>
                `${m.brand_name} ${m.model_name}`.toLowerCase().includes(q))
            .slice(0, 8);
    })();

    useEffect(() => {
        const fetchCities = async () => {
            try {
                const citiesData = await masterService.getCities();
                // Kota yang sudah punya inspektor (aktif) di atas; kota yang belum dilayani
                // tetap ditampilkan tetapi tidak bisa dipilih (lihat pilihan kota di langkah Lokasi).
                setCities([...citiesData].sort((a: any, b: any) =>
                    Number(b.is_active) - Number(a.is_active) || String(a.name).localeCompare(String(b.name))));
            } catch (error) {
                toast.error("Gagal memuat data kota.");
            }
        };
        fetchCities();
    }, []);

    // (#1) Setelah tamu login/daftar, pulihkan isian booking yang tersimpan
    // lalu langsung ke langkah Konfirmasi.
    useEffect(() => {
        if (!user) return;
        const raw = sessionStorage.getItem("pendingBooking");
        if (raw) {
            try {
                const saved = JSON.parse(raw);
                const phone = saved.phone || (user as any).phone || "";
                setFormData(f => ({
                    ...f, ...saved,
                    fullName: saved.fullName || user.name || "",
                    phone,
                    email: saved.email || user.email || "",
                }));
                // Nomor telepon belum valid -> kembali ke Data Diri dulu.
                setStep(teleponValid(phone) ? 4 : 1);
            } catch { /* ignore */ }
            sessionStorage.removeItem("pendingBooking");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const [categories, setCategories] = useState<any[]>([]);
    useEffect(() => {
        masterService.getCategories?.().then(d => setCategories(Array.isArray(d) ? d : [])).catch(() => setCategories([]));
    }, []);
    const currentCategory = categories.find(c => String(c.id) === String(formData.category_id));
    const inspectionPrice = currentCategory?.price ?? 0;

    // Setiap pindah langkah (Selanjutnya/Kembali), tampilan kembali ke atas halaman.
    const langkahAwal = useRef(true);
    useEffect(() => {
        if (langkahAwal.current) { langkahAwal.current = false; return; }
        gulirKeAtasHalaman();
    }, [step]);

    const nextStep = () => setStep(s => Math.min(s + 1, 4));
    const prevStep = () => setStep(s => Math.max(s - 1, 1));

    // Kode wilayah plat nomor (huruf depan), dikelompokkan per wilayah
    const PLAT_GROUPS: { label: string; codes: string[] }[] = [
        { label: "Jawa Timur", codes: ["L", "W", "S", "N", "M", "P", "AE", "AG"] },
        { label: "Jabodetabek / DKI", codes: ["B"] },
        { label: "Jawa Barat", codes: ["D", "F", "E", "T", "Z"] },
        { label: "Jawa Tengah & DIY", codes: ["G", "H", "K", "R", "AA", "AB", "AD"] },
        { label: "Banten", codes: ["A"] },
        { label: "Bali & Nusa Tenggara", codes: ["DK", "DR", "EA", "DH", "EB", "ED"] },
        { label: "Sumatra", codes: ["BL", "BB", "BK", "BA", "BM", "BP", "BG", "BD", "BE", "BH", "BN"] },
        { label: "Kalimantan", codes: ["KB", "DA", "KH", "KT", "KU"] },
        { label: "Sulawesi", codes: ["DB", "DL", "DM", "DN", "DT", "DD", "DC"] },
        { label: "Maluku & Papua", codes: ["DE", "DG", "PA", "PB"] },
    ];

    // Gabungkan 3 bagian plat -> "L 1234 ABC"
    const plateFull = (fd: typeof formData) =>
        [fd.platWilayah, fd.platAngka, fd.platSeri].map(s => (s || "").trim()).filter(Boolean).join(" ");

    const updateForm = (key: string, value: string) => {
        setFormData(prev => {
            const newData = { ...prev, [key]: value };
            // Ganti jenis kendaraan -> reset pilihan paket (paket difilter per jenis)
            if (key === 'vehicle_type') {
                newData.category_id = "";
            }
            return newData;
        });
    };

    const handleSubmit = async () => {
        // (#1) Tamu boleh isi form dulu; saat konfirmasi baru diminta login/daftar.
        if (!user) {
            sessionStorage.setItem("pendingBooking", JSON.stringify(formData));
            toast.info("Silakan masuk atau daftar untuk menyelesaikan booking Anda.");
            navigate("/login", { state: { from: "/booking/new", booking: true } });
            return;
        }
        setIsSubmitting(true);
        try {
            await api.post('/bookings', {
                city_id: formData.city_id,
                address: formData.address,
                latitude: formData.latitude,
                longitude: formData.longitude,
                category_id: formData.category_id,
                plate_number: plateFull(formData) || null,
                scheduled_date: formData.inspectionDate,
                scheduled_time: formData.inspectionTime,
                notes: formData.specialRequest,
                vehicle_type: formData.vehicle_type,
                contact_phone: normalisasiTelepon(formData.phone),
                asking_price: formData.askingPrice || null,
            });

            toast.success("Booking berhasil dibuat!");
            navigate("/customer/booking");
        } catch (error: any) {
            console.error("Booking error:", error);
            const data = error.response?.data;
            const msg = data?.detail ? `${data.message}: ${data.detail}` : (data?.message || "Terjadi kesalahan saat membuat booking.");
            toast.error(msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    const steps = [
        { id: 1, label: "Data Diri", icon: User },
        { id: 2, label: formData.vehicle_type === "mobil" ? "Mobil" : "Motor", icon: formData.vehicle_type === "mobil" ? Car : () => <span className="text-[20px] leading-none block">🏍️</span> },
        { id: 3, label: "Lokasi", icon: MapPin },
        { id: 4, label: "Konfirmasi", icon: ShieldCheck },
    ];

    // ── Kecocokan titik peta dengan kota yang dipilih ─────────────────────
    // Mencegah kasus kota Bandung tetapi titik ditandai di Surabaya. Aturan
    // yang sama ditegakkan ulang di server saat booking dikirim.
    const kotaTerpilih: any = cities.find((c: any) => String(c.id) === String(formData.city_id));
    const jarakKeKota = (() => {
        if (!kotaTerpilih?.latitude || !kotaTerpilih?.longitude) return null;
        if (formData.latitude == null || formData.longitude == null) return null;
        const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
        const dLat = rad(formData.latitude - Number(kotaTerpilih.latitude));
        const dLon = rad(formData.longitude - Number(kotaTerpilih.longitude));
        const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(rad(Number(kotaTerpilih.latitude))) * Math.cos(rad(formData.latitude)) *
            Math.sin(dLon / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(a));
    })();
    const batasKm = Number(kotaTerpilih?.radius_km) || 60;
    const lokasiDiLuarKota = jarakKeKota != null && jarakKeKota > batasKm;

    // Alamat harus benar-benar dapat dipakai inspektor menemukan lokasi.
    // Aturan yang sama ditegakkan ulang di server.
    const ALAMAT_MIN = 15;
    const alamatBersih = formData.address.trim().replace(/\s+/g, " ");
    const alamatWajar =
        alamatBersih.length >= ALAMAT_MIN &&
        alamatBersih.split(" ").filter(Boolean).length >= 3 &&
        !/^(.)\1+$/.test(alamatBersih.replace(/\s/g, ""));

    const isStepValid = () => {
        if (step === 1) {
            return formData.fullName.trim() !== "" &&
                teleponValid(formData.phone) &&
                formData.email.trim() !== "";
        }
        if (step === 2) {
            return formData.category_id !== "";
        }
        if (step === 3) {
            return formData.city_id !== "" &&
                Number(kotaTerpilih?.is_active) === 1 &&
                formData.inspectionDate !== "" &&
                formData.inspectionDate >= minDateStr &&
                alamatWajar &&
                !lokasiDiLuarKota;
        }
        return true;
    };

    const inner = (
        <>
            <PageHeader
                title="Buat Booking Baru"
                subtitle="Lengkapi data untuk menjadwalkan inspeksi mobil Anda."
            />

            <div className="max-w-4xl mx-auto">
                {/* Progress Stepper */}
                <div className="flex items-center justify-between mb-12 relative px-4">
                    <div className="absolute top-1/2 left-0 w-full h-0.5 bg-slate-200 -translate-y-1/2 z-0" />
                    {steps.map((s) => (
                        <div key={s.id} className="relative z-10 flex flex-col items-center">
                            <div className={cn(
                                "w-12 h-12 rounded-full flex items-center justify-center border-4 transition-all duration-300",
                                step >= s.id ? "bg-blue-600 border-blue-100 text-white shadow-lg shadow-blue-200" : "bg-white border-slate-100 text-slate-400"
                            )}>
                                {step > s.id ? <CheckCircle2 size={24} /> : <s.icon size={22} />}
                            </div>
                            <span className={cn(
                                "text-[10px] sm:text-xs font-bold uppercase tracking-wider mt-3 whitespace-nowrap",
                                step >= s.id ? "text-blue-600" : "text-slate-400"
                            )}>
                                {s.label}
                            </span>
                        </div>
                    ))}
                    <div
                        className="absolute top-1/2 left-0 h-0.5 bg-blue-600 -translate-y-1/2 transition-all duration-500 z-0"
                        style={{ width: `${((step - 1) / (steps.length - 1)) * 100}%` }}
                    />
                </div>

                <AnimatePresence mode="wait">
                    <motion.div
                        key={step}
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        transition={{ duration: 0.3 }}
                    >
                        <Card className="border-none shadow-xl shadow-slate-200/50 rounded-2xl overflow-hidden">
                            <CardHeader className="bg-slate-50/50 border-b p-6 sm:p-8">
                                <CardTitle className="text-xl">
                                    {steps[step - 1].label}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-6 sm:p-8">
                                {step === 1 && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label>Nama Lengkap</Label>
                                            <Input value={formData.fullName} onChange={(e) => updateForm("fullName", e.target.value)} placeholder="Masukkan nama sesuai KTP" className="py-6 rounded-xl" />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Nomor Telepon</Label>
                                            <Input type="tel" inputMode="tel" value={formData.phone} onChange={(e) => updateForm("phone", e.target.value)} placeholder="081234567890"
                                                aria-invalid={formData.phone.trim() !== "" && !teleponValid(formData.phone)} className="py-6 rounded-xl" />
                                            {formData.phone.trim() !== "" && !teleponValid(formData.phone) && (
                                                <p className="text-xs text-red-500 font-medium">{PESAN_TELEPON}</p>
                                            )}
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label>Email</Label>
                                            <Input value={formData.email} onChange={(e) => updateForm("email", e.target.value)} placeholder="email@domain.com" className="py-6 rounded-xl" />
                                        </div>
                                    </div>
                                )}

                                {step === 2 && (
                                    <div className="space-y-6">
                                        <div className="space-y-3">
                                            <Label className="text-sm font-black text-slate-700 uppercase tracking-wider">Jenis Kendaraan</Label>
                                            <div className="grid grid-cols-2 gap-4">
                                                <button
                                                    type="button"
                                                    onClick={() => updateForm("vehicle_type", "mobil")}
                                                    className={cn(
                                                        "py-4 rounded-2xl font-bold flex items-center justify-center gap-3 border transition-all duration-300 shadow-sm",
                                                        formData.vehicle_type === "mobil"
                                                            ? "bg-blue-600 border-blue-600 text-white shadow-blue-100 scale-[1.02]"
                                                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                                                    )}
                                                >
                                                    <Car size={20} /> Mobil (Car)
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => updateForm("vehicle_type", "motor")}
                                                    className={cn(
                                                        "py-4 rounded-2xl font-bold flex items-center justify-center gap-3 border transition-all duration-300 shadow-sm",
                                                        formData.vehicle_type === "motor"
                                                            ? "bg-blue-600 border-blue-600 text-white shadow-blue-100 scale-[1.02]"
                                                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                                                    )}
                                                >
                                                    <span className="text-lg">🏍️</span> Motor (Motorcycle)
                                                </button>
                                            </div>
                                        </div>

                                        {/* Pilih PAKET/KATEGORI (sesuai proposal: harga per jenis kendaraan) */}
                                        <div className="space-y-3">
                                            <Label className="text-sm font-black text-slate-700 uppercase tracking-wider">Pilih Paket Inspeksi</Label>

                                            {/* Bantuan: cari nama mobil -> paket dipilihkan otomatis */}
                                            <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3 space-y-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setBukaBantuan(v => !v)}
                                                    className="text-xs font-bold text-blue-700 hover:text-blue-800"
                                                >
                                                    {formData.vehicle_type === "motor" ? "Tidak tahu motor Anda termasuk jenis apa? Cari di sini" : "Tidak tahu kendaraan Anda termasuk jenis apa? Cari di sini"}
                                                </button>
                                                {bukaBantuan && (
                                                    <div className="space-y-2">
                                                        <Input
                                                            placeholder={formData.vehicle_type === "motor" ? "Ketik nama motor, mis. Beat, Vario, NMAX" : "Ketik nama mobil, mis. Avanza, Brio, Fortuner"}
                                                            value={cariModel}
                                                            onChange={(e) => setCariModel(e.target.value)}
                                                            className="bg-white"
                                                        />
                                                        {cariModel.trim().length >= 2 && (
                                                            hasilCari.length === 0 ? (
                                                                <p className="text-xs text-slate-500 px-1">
                                                                    Kendaraan tidak ditemukan. Silakan pilih paket secara manual di bawah,
                                                                    atau hubungi kami bila ragu.
                                                                </p>
                                                            ) : (
                                                                <div className="space-y-1">
                                                                    {hasilCari.map((m: any) => (
                                                                        <button
                                                                            type="button"
                                                                            key={m.model_id}
                                                                            onClick={() => {
                                                                                updateForm("category_id", String(m.category_id));
                                                                                setCariModel("");
                                                                                setBukaBantuan(false);
                                                                                toast.success(`${m.brand_name} ${m.model_name} termasuk ${m.category_name}. Paket sudah dipilihkan.`);
                                                                            }}
                                                                            className="w-full text-left px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 transition-colors"
                                                                        >
                                                                            <span className="font-bold text-slate-800 text-sm">{m.brand_name} {m.model_name}</span>
                                                                            <span className="block text-[11px] text-blue-700 font-semibold">{m.category_name}</span>
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            )
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                {categories.filter(c => c.vehicle_type === formData.vehicle_type).length === 0 ? (
                                                    <p className="text-sm text-slate-400 col-span-2">Belum ada paket untuk jenis ini.</p>
                                                ) : (
                                                    categories.filter(c => c.vehicle_type === formData.vehicle_type).map(c => {
                                                        const active = String(formData.category_id) === String(c.id);
                                                        return (
                                                            <button
                                                                type="button"
                                                                key={c.id}
                                                                onClick={() => updateForm("category_id", String(c.id))}
                                                                className={cn(
                                                                    "text-left p-4 rounded-2xl border transition-all duration-300 shadow-sm",
                                                                    active
                                                                        ? "bg-blue-600 border-blue-600 text-white shadow-blue-100 scale-[1.01]"
                                                                        : "bg-white border-slate-200 hover:bg-slate-50"
                                                                )}
                                                            >
                                                                <p className={cn("font-black", active ? "text-white" : "text-slate-800")}>{c.name}</p>
                                                                <p className={cn("text-lg font-black mt-1", active ? "text-white" : "text-blue-600")}>
                                                                    Rp {Number(c.price).toLocaleString("id-ID")}
                                                                </p>
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                            <p className="text-xs text-slate-400">Detail merek/model kendaraan akan dicatat oleh inspektor saat inspeksi.</p>
                                        </div>

                                        <div className="grid grid-cols-1 gap-6">
                                            <div className="space-y-2 md:col-span-2">
                                            <Label className="text-sm font-bold text-slate-700">Plat Nomor</Label>
                                            {/* Ketiga bagian disatukan dalam satu bingkai agar terbaca sebagai
                                                SATU plat nomor, bukan tiga isian terpisah. Fokus berpindah
                                                otomatis: kode -> angka -> huruf. */}
                                            <div className="inline-flex items-stretch rounded-xl border-2 border-slate-300 bg-white focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all">
                                                {/* Kode wilayah */}
                                                <Select
                                                    value={formData.platWilayah}
                                                    onValueChange={(v) => { updateForm("platWilayah", v); setTimeout(() => angkaRef.current?.focus(), 0); }}
                                                >
                                                    <SelectTrigger className="h-14 w-[4.5rem] shrink-0 rounded-l-[0.6rem] rounded-r-none border-0 bg-slate-50 px-2 text-lg font-black uppercase tracking-wider justify-center focus:ring-0">
                                                        <SelectValue placeholder="—">{formData.platWilayah || "—"}</SelectValue>
                                                    </SelectTrigger>
                                                    {/* alignItemWithTrigger={false}: secara bawaan popup digeser agar item
                                                        TERPILIH sejajar dengan trigger. Pada daftar kode wilayah yang
                                                        panjang, kode di bagian bawah (mis. PA) membuat popup terdorong
                                                        jauh ke atas hingga keluar layar. Dengan ini popup tampil normal
                                                        di bawah trigger. */}
                                                    <SelectContent
                                                        className="max-h-72 min-w-[7rem]"
                                                        align="start"
                                                        alignItemWithTrigger={false}
                                                    >
                                                        {PLAT_GROUPS.map((g) => (
                                                            <SelectGroup key={g.label}>
                                                                <SelectLabel className="text-[11px] text-slate-400">{g.label}</SelectLabel>
                                                                {g.codes.map((c) => (
                                                                    <SelectItem key={c} value={c} className="font-bold">{c}</SelectItem>
                                                                ))}
                                                            </SelectGroup>
                                                        ))}
                                                    </SelectContent>
                                                </Select>

                                                <div className="w-px bg-slate-200 shrink-0" aria-hidden />

                                                {/* Angka — pindah otomatis ke huruf setelah 4 digit */}
                                                <Input
                                                    ref={angkaRef}
                                                    type="text"
                                                    inputMode="numeric"
                                                    maxLength={4}
                                                    placeholder="1234"
                                                    aria-label="Angka plat nomor"
                                                    value={formData.platAngka}
                                                    onChange={(e) => {
                                                        const v = e.target.value.replace(/\D/g, "");
                                                        updateForm("platAngka", v);
                                                        if (v.length === 4) seriRef.current?.focus();
                                                    }}
                                                    className="h-14 w-[6.5rem] shrink-0 rounded-none border-0 bg-white text-center text-lg font-black tracking-[0.2em] placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-300 focus-visible:ring-0"
                                                />

                                                <div className="w-px bg-slate-200 shrink-0" aria-hidden />

                                                {/* Huruf belakang — kembali ke angka bila dihapus habis */}
                                                <Input
                                                    ref={seriRef}
                                                    type="text"
                                                    maxLength={3}
                                                    placeholder="ABC"
                                                    aria-label="Huruf belakang plat nomor"
                                                    value={formData.platSeri}
                                                    onChange={(e) => updateForm("platSeri", e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase())}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Backspace" && !formData.platSeri) angkaRef.current?.focus();
                                                    }}
                                                    className="h-14 w-[5.5rem] shrink-0 rounded-r-[0.6rem] rounded-l-none border-0 bg-white text-center text-lg font-black tracking-[0.2em] uppercase placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-300 focus-visible:ring-0"
                                                />
                                            </div>
                                            <p className="text-xs text-slate-400">
                                                Kode wilayah • angka • huruf belakang.
                                                {plateFull(formData) && <> Hasil: <span className="font-bold text-blue-600">{plateFull(formData)}</span></>}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                                )}

                                {step === 3 && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label className="text-sm font-bold text-slate-700">Kota Lokasi Inspeksi</Label>
                                            <Select value={formData.city_id} onValueChange={(v) => updateForm("city_id", v)}>
                                                <SelectTrigger className="w-full py-7 rounded-xl border-slate-200 bg-white shadow-sm transition-all focus:ring-2 focus:ring-blue-500/20">
                                                    <SelectValue placeholder="Pilih Kota">
                                                        {cities.find(c => c.id.toString() === formData.city_id)?.name}
                                                    </SelectValue>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {cities.map(c => Number(c.is_active) === 1
                                                        ? <SelectItem key={c.id} value={c.id.toString()}>{c.name}</SelectItem>
                                                        : <SelectItem key={c.id} value={c.id.toString()} disabled>
                                                            {c.name} <span className="text-xs text-slate-400">(belum tersedia)</span>
                                                          </SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            {cities.length > 0 && !cities.some(c => Number(c.is_active) === 1) && (
                                                <p className="text-xs text-amber-600 font-medium">Belum ada kota yang dilayani saat ini. Silakan coba lagi nanti.</p>
                                            )}
                                            {kotaTerpilih && Number(kotaTerpilih.is_active) !== 1 && (
                                                <p className="text-xs text-red-500 font-medium">Kota ini belum dilayani. Silakan pilih kota lain.</p>
                                            )}
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-sm font-bold text-slate-700">Tanggal Inspeksi</Label>
                                            <InputTanggal min={minDateStr} value={formData.inspectionDate} onChange={(v) => updateForm("inspectionDate", v)}
                                                className="h-auto py-4 px-3 gap-3 rounded-xl border-slate-200 bg-white shadow-sm" />
                                            {formData.inspectionDate !== "" && formData.inspectionDate < minDateStr && (
                                                <p className="text-xs text-red-500 font-medium mt-1">
                                                    {sandbox
                                                        ? "Tanggal inspeksi tidak boleh di masa lalu."
                                                        : "Tanggal inspeksi paling cepat besok (tidak bisa hari yang sama)."}
                                                </p>
                                            )}
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-sm font-bold text-slate-700">Jam Inspeksi</Label>
                                            <Select value={formData.inspectionTime} onValueChange={(v) => updateForm("inspectionTime", v)}>
                                                <SelectTrigger className="w-full py-7 rounded-xl border-slate-200 bg-white shadow-sm focus:ring-2 focus:ring-blue-500/20">
                                                    <SelectValue placeholder="Pilih Jam">
                                                        {formData.inspectionTime ? `${formData.inspectionTime} WIB` : 'Pilih Jam'}
                                                    </SelectValue>
                                                </SelectTrigger>
                                                <SelectContent className="z-[100] max-h-72" align="start" alignItemWithTrigger={false}>
                                                    {Array.from({ length: 9 }, (_, i) => 8 + i).map((h) => {
                                                        const hh = h.toString().padStart(2, "0") + ":00";
                                                        return <SelectItem key={hh} value={hh}>{hh} WIB</SelectItem>;
                                                    })}
                                                </SelectContent>
                                            </Select>
                                            <p className="text-[11px] text-slate-400">Jam operasional 08:00 – 16:00 WIB.</p>
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label className="text-sm font-bold text-slate-700">Titik Lokasi (Peta)</Label>
                                            <LocationPicker
                                                latitude={formData.latitude}
                                                longitude={formData.longitude}
                                                onChange={(lat, lng) => setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }))}
                                            />
                                            {lokasiDiLuarKota && (
                                                <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                                                    Titik pada peta berjarak sekitar {Math.round(jarakKeKota as number)} km dari {kotaTerpilih?.name}.
                                                    Pindahkan titik ke wilayah {kotaTerpilih?.name}, atau ubah pilihan Kota Lokasi Inspeksi di atas.
                                                </p>
                                            )}
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <Label className="text-sm font-bold text-slate-700">Alamat Lengkap</Label>
                                            <Textarea
                                                placeholder="Tuliskan alamat lengkap lokasi mobil berada (Rumah/Kantor/Showroom)"
                                                className="w-full rounded-xl min-h-[100px] border-slate-200 bg-white shadow-sm focus:ring-2 focus:ring-blue-500/20 p-4"
                                                value={formData.address}
                                                onChange={(e) => updateForm("address", e.target.value)}
                                            />
                                            {formData.address.trim() !== "" && !alamatWajar ? (
                                                <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                                                    Alamat masih terlalu singkat. Tuliskan nama jalan, nomor rumah, dan patokan
                                                    (mis. "Jl. Ngagel Jaya Selatan No. 12, seberang Indomaret") agar inspektor
                                                    dapat menemukan lokasi kendaraan.
                                                </p>
                                            ) : (
                                                <p className="text-[11px] text-slate-400">
                                                    Sertakan nama jalan, nomor, dan patokan agar mudah ditemukan.
                                                </p>
                                            )}
                                        </div>
                                        <div className="space-y-4 pt-2 md:col-span-2">
                                            <Label className="text-sm font-bold text-slate-700">Apakah Anda akan ikut mendampingi saat inspeksi?</Label>
                                            <RadioGroup value={formData.attendInspection} onValueChange={(v) => updateForm("attendInspection", v)} className="flex gap-8">
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="yes" id="r1" />
                                                    <Label htmlFor="r1" className="font-medium">Ya, saya akan datang</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="no" id="r2" />
                                                    <Label htmlFor="r2" className="font-medium">Tidak, serahkan pada inspektor</Label>
                                                </div>
                                            </RadioGroup>
                                        </div>
                                    </div>
                                )}

                                {step === 4 && (
                                    <div className="space-y-8">
                                        <div className="bg-blue-600 rounded-2xl p-8 text-white relative overflow-hidden shadow-xl shadow-blue-200">
                                            <div className="absolute -right-12 -top-12 w-48 h-48 bg-white/10 rounded-full blur-3xl" />
                                            <div className="relative z-10">
                                                <p className="text-blue-100 text-xs font-bold uppercase tracking-widest mb-1">Estimasi Biaya</p>
                                                <h3 className="text-4xl font-black mb-1">
                                                    {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(inspectionPrice)}
                                                </h3>
                                                <p className="text-blue-100 text-[10px] font-medium">Biaya sudah termasuk biaya perjalanan & laporan digital.</p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 px-2">
                                            <div className="space-y-1">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Paket Inspeksi</p>
                                                <h4 className="text-xl font-bold text-slate-900">{currentCategory?.name || '-'}</h4>
                                                <p className="text-sm text-slate-600">{formData.vehicle_type === 'mobil' ? 'Mobil' : 'Motor'} • Rp {Number(inspectionPrice).toLocaleString('id-ID')}</p>
                                                <p className="text-sm text-slate-600">Plat: <span className="font-semibold">{plateFull(formData) || '(diisi saat inspeksi)'}</span></p>
                                                <p className="text-[11px] text-slate-400">Merek/model dicatat inspektor.</p>
                                            </div>
                                            <div className="space-y-1">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Waktu & Lokasi</p>
                                                <h4 className="text-xl font-bold text-slate-900">{formData.inspectionDate ? formatTanggal(formData.inspectionDate) : '-'}</h4>
                                                <p className="text-sm text-slate-600 truncate">{formData.address || '-'}, {cities.find(c => c.id.toString() === formData.city_id)?.name}</p>
                                                {formData.latitude && formData.longitude && (
                                                    <p className="text-[11px] text-slate-400">📍 {formData.latitude}, {formData.longitude}</p>
                                                )}
                                            </div>
                                        </div>

                                        <Separator />

                                        <div className="space-y-3">
                                            <Label>Harga yang Ditawarkan Penjual (Opsional)</Label>
                                            <RupiahInput
                                                value={formData.askingPrice || 0}
                                                onValueChange={(v) => setFormData(prev => ({ ...prev, askingPrice: v }))}
                                                placeholder="Mis. Rp 135.000.000"
                                                className="rounded-xl bg-slate-50 border-slate-100"
                                            />
                                            <p className="text-[12px] text-slate-500">
                                                Diisi bila Anda sudah tahu harga dari penjual. Laporan inspeksi akan menilai apakah harga
                                                tersebut wajar dibandingkan rekomendasi harga berdasarkan kondisi kendaraan. Dapat diubah
                                                nanti di halaman detail booking.
                                            </p>
                                        </div>

                                        <div className="space-y-3">
                                            <Label>Permintaan Khusus (Opsional)</Label>
                                            <Textarea
                                                placeholder="Misal: Cek lebih teliti area pintu kanan karena bekas penyok..."
                                                className="rounded-xl bg-slate-50 border-slate-100"
                                                value={formData.specialRequest}
                                                onChange={(e) => updateForm("specialRequest", e.target.value)}
                                            />
                                        </div>

                                        <div className="space-y-3 pt-2">
                                            <label className="flex items-start gap-3 cursor-pointer group">
                                                <input
                                                    type="checkbox"
                                                    checked={agreeInspect}
                                                    onChange={(e) => setAgreeInspect(e.target.checked)}
                                                    className="mt-0.5 h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                                />
                                                <span className="text-sm text-slate-600 group-hover:text-slate-900">
                                                    Penjual/pemilik bersedia kendaraan diinspeksi selama <span className="font-semibold">± 60 menit</span>.
                                                </span>
                                            </label>
                                            <label className="flex items-start gap-3 cursor-pointer group">
                                                <input
                                                    type="checkbox"
                                                    checked={agreeTerms}
                                                    onChange={(e) => setAgreeTerms(e.target.checked)}
                                                    className="mt-0.5 h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                                />
                                                <span className="text-sm text-slate-600 group-hover:text-slate-900">
                                                    Saya telah membaca dan menyetujui{" "}
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setTermsOpen(true); }}
                                                        className="font-semibold text-blue-600 underline hover:text-blue-700"
                                                    >
                                                        Syarat &amp; Ketentuan
                                                    </button>{" "}
                                                    yang berlaku.
                                                </span>
                                            </label>
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                            <CardFooter className="bg-slate-50/50 border-t p-6 sm:p-8 flex justify-between items-center">
                                <Button
                                    variant="ghost"
                                    className="font-bold text-slate-500 hover:text-slate-900"
                                    onClick={prevStep}
                                    disabled={step === 1 || isSubmitting}
                                >
                                    <ChevronLeft className="mr-2" size={20} /> Kembali
                                </Button>

                                {step < 4 ? (
                                    <Button
                                        className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 px-8 rounded-xl font-bold h-auto py-3 shadow-lg shadow-blue-100 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                                        onClick={nextStep}
                                        disabled={!isStepValid()}
                                    >
                                        Selanjutnya <ChevronRight className="ml-2" size={20} />
                                    </Button>
                                ) : (
                                    <Button
                                        className="bg-green-600 hover:bg-green-700 px-8 rounded-xl font-bold h-auto py-3 shadow-lg shadow-green-100 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                                        onClick={handleSubmit}
                                        disabled={isSubmitting || !agreeInspect || !agreeTerms}
                                    >
                                        {isSubmitting ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Sedang Memproses...
                                            </>
                                        ) : (
                                            "Konfirmasi Booking"
                                        )}
                                    </Button>
                                )}
                            </CardFooter>
                        </Card>
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Modal Syarat & Ketentuan */}
            <Dialog open={termsOpen} onOpenChange={setTermsOpen}>
                <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Syarat &amp; Ketentuan</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-slate-500">{TERMS_INTRO}</p>
                    <div className="space-y-6 mt-2">
                        {TERMS_SECTIONS.map((sec) => (
                            <section key={sec.title}>
                                <h3 className="text-sm font-black text-slate-900 mb-2">{sec.title}</h3>
                                <ul className="space-y-1.5">
                                    {sec.items.map((it, i) => (
                                        <li key={i} className="flex gap-2 text-sm text-slate-600 leading-relaxed">
                                            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                                            <span>{it}</span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ))}
                    </div>
                    <div className="flex justify-end pt-4">
                        <Button
                            className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 rounded-xl"
                            onClick={() => { setAgreeTerms(true); setTermsOpen(false); }}
                        >
                            Saya Mengerti &amp; Setuju
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );

    if (user) return <CustomerLayout>{inner}</CustomerLayout>;
    return (
        <div className="min-h-screen bg-slate-50">
            <PublicNavbar />
            <div className="max-w-5xl mx-auto px-4 py-10">{inner}</div>
        </div>
    );
}
