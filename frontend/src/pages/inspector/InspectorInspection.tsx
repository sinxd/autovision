import React, { useState, useRef, useEffect } from "react";
import * as masterService from "@/lib/masterService";
import InspectorLayout from "@/components/layout/InspectorLayout";
import { confirmDialog } from "@/components/shared/ConfirmDialog";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InputTanggal } from "@/components/shared/InputTanggal";
import { BannerBatasInspeksi } from "@/components/shared/BatasWaktuInspeksi";
import { Textarea } from "@/components/ui/textarea";
import {
    ChevronRight, ChevronLeft, Camera, Check,
    Upload, X, Info, ShieldAlert, CheckCircle2,
    AlertCircle, Loader2, ImageOff, AlertTriangle, Sparkles, TrendingUp, Plus, Wrench, ExternalLink, Search, Video
} from "lucide-react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { RupiahInput } from "@/components/shared/RupiahInput";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn, formatTanggal } from "@/lib/utils";
import { gulirKeAtasElemen } from "@/lib/gulir";
import { decodeWMI } from "@/data/wmi";
import api, { getFileUrl } from "@/lib/api";
import { saveDraft, markSynced, getPendingDrafts } from "@/lib/offlineDraft";
import { getSamsatInfo } from "@/lib/samsatLink";
import RekomendasiHarga from "@/components/inspector/RekomendasiHarga";
// ─── InspectionItem ──────────────────────────────────────────────────────────
// Setiap item wajib: minimal 1 foto + catatan tidak boleh kosong (kecuali N/A; "Tidak dapat diperiksa" cukup alasan)

const InspectionItem = ({
    label, value, onValueChange,
    note, onNoteChange,
    images, onUpload, onRemoveImage, onCaptionChange,
    uploading, showError, onRemove,
    allowVideo, video, onVideoUpload, onRemoveVideo
}: any) => {
    const urlOf = (img: any) => typeof img === 'string' ? img : (img?.url || '');
    const capOf = (img: any) => typeof img === 'string' ? '' : (img?.caption || '');
    const isNA         = value === 'na';
    const tdp          = value === 'tidak_diperiksa'; // hasil uji lapangan: komponen ada tapi tak bisa dicek di lokasi
    const missingPhoto = !tdp && (!images || images.length === 0);
    const missingNote  = !note || note.trim() === '';
    const hasError     = showError && !isNA && (missingPhoto || missingNote);

    return (
        <div className={cn(
            "p-6 rounded-2xl border bg-white space-y-4 hover:shadow-md transition-all",
            hasError && "border-red-300 bg-red-50/40 shadow-red-100"
        )}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                    <h4 className="font-bold text-slate-900">{label}</h4>
                    {onRemove && (
                        <button type="button" onClick={onRemove} title="Hapus item"
                            className="text-slate-300 hover:text-red-500 transition-colors">
                            <X size={15} />
                        </button>
                    )}
                    {hasError && (
                        <span className="flex items-center gap-1 text-[10px] font-bold text-red-500 bg-red-100 px-2 py-0.5 rounded-full">
                            <AlertTriangle size={10} />
                            {missingPhoto && missingNote ? 'Foto & catatan wajib' : missingPhoto ? 'Foto wajib' : tdp ? 'Alasan wajib' : 'Catatan wajib'}
                        </span>
                    )}
                </div>
                <Select value={value} onValueChange={onValueChange}>
                    <SelectTrigger className="w-full sm:w-56 rounded-xl h-10 border-slate-200">
                        <SelectValue placeholder="Kondisi">
                            {({ baik: '\u2705 Baik', cukup: '\u26a0\ufe0f Cukup', kurang: '\u2757 Kurang', rusak: '\u274c Rusak', na: '\u2796 Tidak Ada (N/A)', tidak_diperiksa: '\u{1F6AB} Tidak Dapat Diperiksa' } as Record<string, string>)[value] || 'Kondisi'}
                        </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="baik">✅ Baik</SelectItem>
                        <SelectItem value="cukup">⚠️ Cukup</SelectItem>
                        <SelectItem value="kurang">❗ Kurang</SelectItem>
                        <SelectItem value="rusak">❌ Rusak</SelectItem>
                        <SelectItem value="na">➖ Tidak Ada (N/A)</SelectItem>
                        <SelectItem value="tidak_diperiksa">🚫 Tidak Dapat Diperiksa</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            <Textarea
                placeholder={tdp ? "Alasan tidak dapat diperiksa, mis. butuh alat khusus, harus dibongkar, atau tidak diizinkan pemilik... (wajib diisi)" : "Tambahkan catatan khusus item ini... (wajib diisi)"}
                className={cn(
                    "rounded-xl bg-slate-50 border-none text-sm min-h-[80px] transition-all",
                    showError && missingNote && "bg-red-50 ring-1 ring-red-300 placeholder:text-red-300"
                )}
                value={note}
                onChange={(e) => onNoteChange(e.target.value)}
            />

            {/* Photo area */}
            <div className="space-y-2">
                <div className="flex flex-wrap gap-2 pt-1">
                    {images?.map((img: any, idx: number) => (
                        <div key={idx} className="w-24 space-y-1">
                            <div className="relative w-24 h-20 rounded-xl overflow-hidden border-2 border-slate-200 group shadow-sm">
                                <img src={getFileUrl(urlOf(img))} className="w-full h-full object-cover" alt={`foto ${label} ${idx+1}`} />
                                <button
                                    onClick={() => onRemoveImage(idx)}
                                    className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                                >
                                    <X size={16} className="text-white" />
                                </button>
                            </div>
                            <Input
                                value={capOf(img)}
                                onChange={(e) => onCaptionChange?.(idx, e.target.value)}
                                placeholder="Keterangan…"
                                className="h-7 text-[10px] rounded-lg border-slate-200 px-2"
                            />
                        </div>
                    ))}

                    {/* Placeholder saat foto sedang diunggah */}
                    {Array.from({ length: uploading || 0 }).map((_, i) => (
                        <div key={`uploading-${i}`} className="w-24 space-y-1">
                            <div className="w-24 h-20 rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/50 flex flex-col items-center justify-center">
                                <Loader2 className="animate-spin text-blue-500" size={18} />
                                <span className="text-[9px] text-blue-400 font-bold mt-1">Mengunggah…</span>
                            </div>
                        </div>
                    ))}

                    <label title="Ambil dari kamera atau galeri" className={cn(
                        "w-20 h-20 rounded-xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all text-slate-400 self-start",
                        showError && missingPhoto
                            ? "border-red-300 bg-red-50 text-red-400 hover:border-red-400"
                            : "border-slate-200 hover:bg-slate-50 hover:border-blue-300"
                    )}>
                        <Camera size={18} />
                        <span className="text-[9px] font-bold mt-1 uppercase tracking-wide">Kamera / Galeri</span>
                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                                const files = Array.from(e.target.files || []);
                                if (files.length) onUpload(files);
                                e.target.value = ''; // reset so same file can be re-uploaded
                            }}
                        />
                    </label>
                </div>

                {showError && missingPhoto && (
                    <p className="text-[11px] text-red-500 font-medium flex items-center gap-1">
                        <ImageOff size={11} /> Minimal 1 foto wajib diunggah
                    </p>
                )}

                {allowVideo && (
                    <div className="pt-3 border-t border-slate-100">
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-2">Video (opsional — mis. rekaman suara mesin)</p>
                        {video ? (
                            <div className="space-y-2">
                                <video src={getFileUrl(video)} controls className="w-full rounded-xl max-h-64 bg-black" />
                                <button type="button" onClick={onRemoveVideo} className="text-xs font-bold text-red-500 hover:text-red-600">Hapus video</button>
                            </div>
                        ) : (
                            <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-bold text-blue-600 hover:text-blue-700">
                                <Video size={16} /> Unggah Video
                                <input type="file" accept="video/*" className="hidden"
                                    onChange={(e) => { const f = e.target.files?.[0]; if (f && onVideoUpload) onVideoUpload(f); e.target.value=''; }} />
                            </label>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

// ─── Checklist constants ──────────────────────────────────────────────────────

// Item inspeksi KONDISIONAL: ditambahkan otomatis ke kategori tertentu bila
// konfigurasi unit memenuhi syarat (Opsi 3 — checklist menyesuaikan tiap unit).
type VehicleConfig = { transmission?: string; chassis?: string; origin?: string; powersteering?: string; fuel?: string; drivetrain?: string; throttle?: string; bodytype?: string; motortype?: string; induction?: string };

// Petakan nama kategori/paket -> jenis bodi (untuk standarisasi item per bodi #1)
function bodyTypeFromCategory(name: string): string {
  const n = (name || '').toLowerCase();
  if (n.includes('sedan')) return 'sedan';
  if (n.includes('suv')) return 'suv';
  if (n.includes('mpv') || n.includes('van') || n.includes('besar')) return 'mpv';
  if (n.includes('lcgc') || n.includes('city') || n.includes('kecil')) return 'lcgc';
  if (n.includes('komersial') || n.includes('niaga') || n.includes('pick')) return 'komersial';
  if (n.includes('premium') || n.includes('luxury') || n.includes('mewah')) return 'premium';
  return '';
}
const BODYTYPE_LABEL: Record<string, string> = {
  sedan: 'Sedan', suv: 'SUV', mpv: 'MPV/Van', lcgc: 'LCGC/City Car', komersial: 'Komersial', premium: 'Premium',
};
// Transmisi motor otomatis dari kategori paket (Matic->matic, Bebek->bebek, Sport/Trail->kopling)
function motorTransmissionFromCategory(name: string): string {
  const n = (name || '').toLowerCase();
  if (n.includes('matic') || n.includes('matik') || n.includes('skutik') || n.includes('scooter')) return 'matic';
  if (n.includes('bebek') || n.includes('underbone') || n.includes('cub')) return 'bebek';
  if (n.includes('sport') || n.includes('trail') || n.includes('kopling') || n.includes('manual')) return 'kopling';
  return '';
}
// Tipe motor -> menentukan FORM inspeksi (Matic=A, Bebek=B, Trail=C, Sport=D)
function motorTypeFromCategory(name: string): string {
  const n = (name || '').toLowerCase();
  if (n.includes('matic') || n.includes('matik') || n.includes('skutik') || n.includes('scooter')) return 'matic';
  if (n.includes('bebek') || n.includes('underbone') || n.includes('cub')) return 'bebek';
  if (n.includes('trail') || n.includes('adventure') || n.includes('cross')) return 'trail';
  if (n.includes('sport') || n.includes('kopling') || n.includes('manual')) return 'sport';
  return '';
}
const MOTORTYPE_LABEL: Record<string, string> = {
  matic: 'Matic (Form A)', bebek: 'Bebek (Form B)', trail: 'Trail (Form C)', sport: 'Sport (Form D)',
};
// Bahan bakar TANPA mesin pembakaran dalam (ICE). Semua item khas ICE (oli,
// radiator mesin, transmisi bergigi, kopling, knalpot) otomatis tidak berlaku.
// Tambahkan bahan bakar baru ke daftar ini bila penggeraknya motor listrik.
const TANPA_ICE = ['listrik', 'hidrogen'];
const punyaICE = (c: VehicleConfig) => !TANPA_ICE.includes(c.fuel || '');

const CONDITIONAL_ITEMS: { key: string; cat: 'exterior' | 'interior' | 'engine' | 'kakikaki'; label: string; applies: (c: VehicleConfig, isMotor: boolean) => boolean }[] = [
  // ── Sasis / power steering / transmisi mobil (Fase 2) ──
  { key: 'chassisladder', cat: 'kakikaki', label: 'Sasis Ladder Frame: Karat & Kelurusan',   applies: (c, m) => !m && c.chassis === 'ladder' },
  { key: 'eps',           cat: 'kakikaki', label: 'EPS: Lampu Indikator, Berat & Suara Setir', applies: (c, m) => !m && c.powersteering === 'elektrik' },
  { key: 'hps',           cat: 'kakikaki', label: 'Power Steering Hidraulik: Pompa & Kebocoran',   applies: (c, m) => !m && c.powersteering === 'hidraulik' },
  // Transmisi otomatis DIBEDAKAN: AT (torque converter) vs CVT (sabuk & puli). Uji lapangan 11/2026: item solenoid digabung ke item AT
  { key: 'trans_at',      cat: 'engine',   label: 'Transmisi AT: Hentakan & Selip (Test Drive), ATF bila Ada Dipstick', applies: (c, m) => !m && punyaICE(c) && c.transmission === 'matic' },
  { key: 'trans_cvt',     cat: 'engine',   label: 'Transmisi CVT: Sabuk & Puli, Gejala Selip/Judder', applies: (c, m) => !m && punyaICE(c) && c.transmission === 'cvt' },
  { key: 'transmanual',   cat: 'engine',   label: 'Perpindahan Gigi Manual: Presisi & Sinkron',    applies: (c, m) => !m && punyaICE(c) && c.transmission === 'manual' },
  { key: 'kopling_manual', cat: 'engine',  label: 'Kopling: Injakan & Selip',                      applies: (c, m) => !m && punyaICE(c) && c.transmission === 'manual' },
  { key: 'kopling_kampas', cat: 'engine',  label: 'Kampas Kopling: Ketebalan & Gejala Selip',      applies: (c, m) => !m && punyaICE(c) && c.transmission === 'manual' },
  { key: 'kopling_master', cat: 'engine',  label: 'Master & Slave Silinder Kopling: Kebocoran',    applies: (c, m) => !m && punyaICE(c) && c.transmission === 'manual' },

  // ── Test drive: redaksi menyesuaikan jenis penggerak ──
  { key: 'td_ice',        cat: 'engine',   label: 'Test Drive: Akselerasi & Transmisi',            applies: (c, m) => !m && punyaICE(c) },
  { key: 'td_ev',         cat: 'engine',   label: 'Test Drive: Akselerasi & Regenerative Braking', applies: (c, m) => !m && !punyaICE(c) },

  // ── Sistem pendingin mesin (ICE saja; otomatis TIDAK muncul pada EV); dicek visual/gejala tanpa bongkar. Item radiator transmisi (Eropa) digabung ke Sistem Pendingin ──
  { key: 'cool_airoli',   cat: 'engine',   label: 'Reservoir Coolant: Warna & Indikasi Oli (Mesin Dingin)', applies: (c, m) => !m && punyaICE(c) },
  { key: 'cool_pompa',    cat: 'engine',   label: 'Area Pompa Air: Rembesan & Suara',              applies: (c, m) => !m && punyaICE(c) },
  { key: 'cool_thermo',   cat: 'engine',   label: 'Suhu Kerja Mesin: Indikator Normal & Stabil',   applies: (c, m) => !m && punyaICE(c) },

  // ── MOBIL: Bahan Bakar ──
  // Bensin
  { key: 'bensin_ign',    cat: 'engine', label: 'Pengapian: Idle Halus, Tanpa Misfire & Lampu Check Engine', applies: (c, m) => !m && (c.fuel === 'bensin' || c.fuel === 'hybrid') },
  { key: 'bensin_inj',    cat: 'engine', label: 'Filter Udara (bila Box Dapat Dibuka) & Respons Gas', applies: (c, m) => !m && (c.fuel === 'bensin' || c.fuel === 'hybrid') },
  { key: 'bensin_emisi',  cat: 'engine', label: 'Asap & Bau Gas Buang (Visual)', applies: (c, m) => !m && (c.fuel === 'bensin' || c.fuel === 'hybrid') },
  // Diesel
  { key: 'diesel_inj',    cat: 'engine', label: 'Injektor & Pompa Injeksi', applies: (c, m) => !m && c.fuel === 'diesel' },
  { key: 'diesel_turbo',  cat: 'engine', label: 'Turbo & Intercooler',                    applies: (c, m) => !m && c.fuel === 'diesel' },
  // Mesin bensin/hybrid berturbo (mis. Raize, Creta, Almaz): item turbo muncul
  // hanya bila induksi dipilih 'turbo' pada Konfigurasi Unit.
  { key: 'bensin_turbo',  cat: 'engine', label: 'Turbo & Intercooler (Mesin Bensin)',      applies: (c, m) => !m && c.induction === 'turbo' && (c.fuel === 'bensin' || c.fuel === 'hybrid') },
  { key: 'diesel_glow',   cat: 'engine', label: 'Glow Plug',               applies: (c, m) => !m && c.fuel === 'diesel' },
  { key: 'diesel_filter', cat: 'engine', label: 'Filter Solar & Water Separator',         applies: (c, m) => !m && c.fuel === 'diesel' },
  { key: 'diesel_asap',   cat: 'engine', label: 'Warna Asap Knalpot',  applies: (c, m) => !m && c.fuel === 'diesel' },
  // EV / Listrik
  { key: 'ev_batt',       cat: 'engine', label: 'Baterai Traksi: SoH & Kapasitas',        applies: (c, m) => !m && c.fuel === 'listrik' },
  { key: 'ev_cool',       cat: 'engine', label: 'Sistem Pendingin Baterai',               applies: (c, m) => !m && c.fuel === 'listrik' },
  { key: 'ev_inv',        cat: 'engine', label: 'Inverter & Motor Listrik',               applies: (c, m) => !m && c.fuel === 'listrik' },
  { key: 'ev_charge',     cat: 'engine', label: 'On-board Charger & Port Pengisian',      applies: (c, m) => !m && c.fuel === 'listrik' },
  { key: 'ev_hv',         cat: 'engine', label: 'Kabel Tegangan Tinggi & Isolasi',   applies: (c, m) => !m && c.fuel === 'listrik' },
  { key: 'ev_reduksi',    cat: 'engine', label: 'Gigi Reduksi & Mode Berkendara (R-N-D)', applies: (c, m) => !m && !punyaICE(c) },
  // Hybrid
  { key: 'hyb_batt',      cat: 'engine', label: 'Baterai Hybrid: SoH & Regeneratif',      applies: (c, m) => !m && c.fuel === 'hybrid' },
  { key: 'hyb_switch',    cat: 'engine', label: 'Peralihan Mesin - Motor Listrik',        applies: (c, m) => !m && c.fuel === 'hybrid' },
  { key: 'hyb_inv',       cat: 'engine', label: 'Inverter Hybrid',                        applies: (c, m) => !m && c.fuel === 'hybrid' },
  // Hidrogen (FCEV) — sel bahan bakar; tetap punya motor listrik & baterai buffer
  { key: 'h2_tank',       cat: 'engine', label: 'Tangki Hidrogen: Tekanan & Masa Pakai',   applies: (c, m) => !m && c.fuel === 'hidrogen' },
  { key: 'h2_stack',      cat: 'engine', label: 'Fuel Cell Stack: Efisiensi & Degradasi',  applies: (c, m) => !m && c.fuel === 'hidrogen' },
  { key: 'h2_leak',       cat: 'engine', label: 'Sensor & Katup Kebocoran Hidrogen',       applies: (c, m) => !m && c.fuel === 'hidrogen' },
  { key: 'h2_port',       cat: 'engine', label: 'Port & Nozzle Pengisian Hidrogen',        applies: (c, m) => !m && c.fuel === 'hidrogen' },
  { key: 'h2_batt',       cat: 'engine', label: 'Baterai Penyangga (Buffer): SoH',         applies: (c, m) => !m && c.fuel === 'hidrogen' },
  { key: 'h2_inv',        cat: 'engine', label: 'Inverter & Motor Listrik',                applies: (c, m) => !m && c.fuel === 'hidrogen' },
  { key: 'h2_hv',         cat: 'engine', label: 'Kabel Tegangan Tinggi & Isolasi',         applies: (c, m) => !m && c.fuel === 'hidrogen' },

  // ── MOBIL: Penggerak ──
  { key: 'fwd_cv',        cat: 'kakikaki', label: 'CV Joint/As Roda Depan', applies: (c, m) => !m && c.drivetrain === 'fwd' },
  { key: 'fwd_boot',      cat: 'kakikaki', label: 'Karet Boot As Roda',                        applies: (c, m) => !m && c.drivetrain === 'fwd' },
  { key: 'rwd_gardan',    cat: 'kakikaki', label: 'Gardan Belakang & Oli Gardan',              applies: (c, m) => !m && c.drivetrain === 'rwd' },
  { key: 'rwd_kopel',     cat: 'kakikaki', label: 'As Kopel/Propeller Shaft & Cross Joint',    applies: (c, m) => !m && c.drivetrain === 'rwd' },
  { key: 'awd_transfer',  cat: 'kakikaki', label: 'Transfer Case & Gardan Depan-Belakang',     applies: (c, m) => !m && c.drivetrain === 'awd' },
  { key: 'awd_coupling',  cat: 'kakikaki', label: 'Kopling AWD/Viscous & Sistem 4WD',          applies: (c, m) => !m && c.drivetrain === 'awd' },

  // ── MOTOR: Sistem Gas ──
  { key: 'tbw',      cat: 'interior', label: 'Throttle-by-Wire: Sensor Gas & Riding Mode', applies: (c, m) => m && c.throttle === 'tbw' },
  { key: 'kabelgas', cat: 'interior', label: 'Tali Gas: Kelancaran & Free Play',  applies: (c, m) => m && c.throttle === 'kabel' },

  // ── MOBIL: Standarisasi per JENIS BODI (#1) — otomatis dari kategori/paket ──
  { key: 'body_sedan_bagasi', cat: 'exterior', label: 'Bagasi Terpisah', applies: (c, m) => !m && c.bodytype === 'sedan' },
  { key: 'body_suv_kolong',   cat: 'kakikaki', label: 'Kolong & Pelindung Bawah (Visual dengan Senter)', applies: (c, m) => !m && c.bodytype === 'suv' },
  { key: 'body_suv_roof',     cat: 'exterior', label: 'Roof Rail & Atap',                            applies: (c, m) => !m && c.bodytype === 'suv' },
  { key: 'body_mpv_row3',     cat: 'interior', label: 'Kursi Baris ke-3 & Mekanisme Lipat',          applies: (c, m) => !m && c.bodytype === 'mpv' },
  { key: 'body_mpv_slide',    cat: 'interior', label: 'Pintu Geser',                      applies: (c, m) => !m && c.bodytype === 'mpv' },
  { key: 'body_lcgc_fitur',   cat: 'interior', label: 'Kelistrikan & Fitur Dasar', applies: (c, m) => !m && c.bodytype === 'lcgc' },
  { key: 'body_kom_kargo',    cat: 'exterior', label: 'Bak/Ruang Kargo & Suspensi Beban',            applies: (c, m) => !m && c.bodytype === 'komersial' },
  { key: 'body_prem_modul',   cat: 'interior', label: 'Modul Elektronik & Sensor Kompleks',          applies: (c, m) => !m && c.bodytype === 'premium' },
  { key: 'body_prem_riwayat', cat: 'interior', label: 'Riwayat Servis Resmi & Keaslian',             applies: (c, m) => !m && c.bodytype === 'premium' },
];

// Opsi pilihan konfigurasi per jenis kendaraan
const CONFIG_FIELDS = {
  mobil: [
    // Jenis bodi terdeteksi otomatis dari nama paket booking; dropdown ini
    // fallback/koreksi manual bila nama paket tidak mengandung kata kunci.
    { key: 'bodytype',     label: 'Jenis Bodi', options: [['sedan', 'Sedan'], ['suv', 'SUV'], ['mpv', 'MPV/Van'], ['lcgc', 'LCGC/City Car'], ['komersial', 'Komersial'], ['premium', 'Premium']] },
    { key: 'transmission', label: 'Transmisi', options: [['manual', 'Manual'], ['matic', 'AT (Torque Converter)'], ['cvt', 'CVT / IVT']] },
    { key: 'chassis',      label: 'Jenis Sasis', options: [['monokok', 'Monokok'], ['ladder', 'Ladder Frame']] },
    { key: 'origin',       label: 'Asal Merek',  options: [['jepang', 'Jepang/Asia'], ['eropa', 'Eropa'], ['lainnya', 'Lainnya']] },
    { key: 'powersteering', label: 'Power Steering', options: [['hidraulik', 'Hidraulik'], ['elektrik', 'Elektrik (EPS)'], ['manual', 'Manual']] },
    { key: 'fuel',         label: 'Bahan Bakar', options: [['bensin', 'Bensin'], ['diesel', 'Diesel'], ['hybrid', 'Hybrid'], ['listrik', 'Listrik (EV)'], ['hidrogen', 'Hidrogen (FCEV)']] },
    { key: 'induction',    label: 'Induksi Mesin', options: [['na', 'Naturally Aspirated'], ['turbo', 'Turbo/Supercharger']] },
    { key: 'drivetrain',   label: 'Penggerak', options: [['fwd', 'FWD (depan)'], ['rwd', 'RWD (belakang)'], ['awd', 'AWD/4WD']] },
  ],
  motor: [
    { key: 'throttle',     label: 'Sistem Gas', options: [['kabel', 'Tali Gas Konvensional'], ['tbw', 'Throttle-by-Wire']] },
  ],
} as const;

// Gabungkan item kondisional ke checklist sesuai konfigurasi (preserve status item yang ada)
// Item DASAR yang disembunyikan pada kondisi tertentu (kebalikan CONDITIONAL_ITEMS).
// Contoh: mobil listrik tidak punya oli mesin, knalpot, maupun pendingin mesin
// (pendingin BATERAI punya item kondisionalnya sendiri: ev_cool). Mobil hidrogen
// (FCEV) juga tanpa oli & knalpot, tetapi Sistem Pendingin tetap ada untuk fuel cell.
const EXCLUDED_BASE_ITEMS: { cat: 'exterior' | 'interior' | 'engine' | 'kakikaki'; label: string; excludeWhen: (c: VehicleConfig, isMotor: boolean) => boolean }[] = [
  { cat: 'engine', label: 'Oli Mesin',        excludeWhen: (c, m) => !m && !punyaICE(c) },
  { cat: 'engine', label: 'Sistem Pendingin', excludeWhen: (c, m) => !m && c.fuel === 'listrik' },
  { cat: 'engine', label: 'Knalpot',          excludeWhen: (c, m) => !m && !punyaICE(c) },
];

function mergeConditional(
  lists: { exterior: any[]; interior: any[]; engine: any[]; kakikaki: any[] },
  cfg: VehicleConfig,
  isMotor: boolean
) {
  const out: any = { exterior: [...lists.exterior], interior: [...lists.interior], engine: [...lists.engine], kakikaki: [...lists.kakikaki] };
  (['exterior', 'interior', 'engine', 'kakikaki'] as const).forEach((cat) => {
    // buang item auto yang tak berlaku lagi
    out[cat] = out[cat].filter((it: any) => !it.auto || CONDITIONAL_ITEMS.find(c => c.key === it.auto)?.applies(cfg, isMotor));
    // tambah item auto yang berlaku & belum ada
    CONDITIONAL_ITEMS.filter(c => c.cat === cat && c.applies(cfg, isMotor)).forEach((c) => {
      if (!out[cat].some((it: any) => it.auto === c.key)) {
        out[cat].push({ id: `auto_${c.key}`, label: c.label, status: 'baik', note: '', images: [], auto: c.key });
      }
    });
    // sembunyikan item dasar yang tak relevan (mis. Knalpot pada EV);
    // munculkan kembali bila kondisi tak lagi berlaku (mis. ganti bahan bakar)
    EXCLUDED_BASE_ITEMS.filter(e => e.cat === cat).forEach((e) => {
      if (e.excludeWhen(cfg, isMotor)) {
        out[cat] = out[cat].filter((it: any) => it.auto || it.label !== e.label);
      } else if (!isMotor && !out[cat].some((it: any) => !it.auto && it.label === e.label)) {
        out[cat].push({ id: `base_${e.label.replace(/\W+/g, '_').toLowerCase()}`, label: e.label, status: 'baik', note: '', images: [] });
      }
    });
  });
  return out;
}

// ── Daftar item inspeksi (revisi dosen: 4 kategori — Eksterior, Interior, Mesin, Kaki-kaki) ──
const CAR_EXTERIOR  = ["Kondisi Cat","Panel Bodi","Pintu","Kaca Depan & Belakang","Kaca Samping & Karet Kaca","Wiper & Washer","Lampu","Spion","Bullhead/Apron","Indikasi Bekas Banjir","Kelengkapan: Ban Serep, Dongkrak & Toolkit"];
const CAR_INTERIOR  = ["Dashboard","Jok","Panel Pintu","Plafon","Karpet","Konsol Tengah","Sistem Audio","AC","Kisi AC","Speedometer & MID (Multi Information Display)","Power Window & Central Lock","Klakson","Setir/Kemudi","Sabuk Pengaman"];
// "Transmisi" & "Kopling" TIDAK di daftar dasar — muncul via item kondisional
// sesuai jenis transmisi (manual/matic/CVT) agar mobil matic tidak dapat item Kopling.
// "Test Drive: Akselerasi & Transmisi" TIDAK di daftar dasar — versinya berbeda
// untuk kendaraan ICE dan EV (lihat CONDITIONAL_ITEMS: td_ice / td_ev).
const CAR_ENGINE    = ["Kondisi Mesin","Oli Mesin","Sistem Pendingin","Aki & Kelistrikan","Knalpot","Diagnostic Scan (OBD): Kode Error"];
// "Power Steering" TIDAK di daftar dasar — sudah dicakup item kondisional
// EPS/Hidraulik; mobil dengan setir manual memang tidak punya item PS.
const CAR_KAKIKAKI  = ["Sistem Pengereman","Kampas Rem","Rem Parkir/Rem Tangan","Suspensi Depan","Suspensi Belakang","Tie Rod & Ball Joint","Link Stabilizer","Ban & Velg","Karat & Kebocoran Kolong (Underbody)","Test Drive: Pengereman & Kemudi"];
const MOTOR_EXTERIOR = ["Kondisi Cat","Bodi/Fairing","Rangka & Sasis","Lampu","Spion","Standar"];
const MOTOR_INTERIOR = ["Jok","Speedometer","Stang/Kemudi","Kunci Kontak","Klakson & Sakelar","Handgrip","Tuas/Grip Gas"];
const MOTOR_ENGINE   = ["Kondisi Mesin","Suara Mesin","Oli Mesin","Sistem Pendingin","Aki & Kelistrikan","Knalpot","Test Drive: Akselerasi & Perpindahan"];
const MOTOR_KAKIKAKI = ["Sistem Pengereman","Kampas Rem","Tuas Rem","Komstir (Bearing Setang)","Bearing Roda","Shockbreaker","Ban & Velg","Rantai/V-Belt","Test Drive: Pengereman & Handling"];

// ── Standarisasi FORM inspeksi MOTOR per tipe/paket (isi tiap tab BERBEDA) ──
// interior = tab "Instrumen & Kemudi"
const MOTOR_FORMS: Record<string, { exterior: string[]; interior: string[]; engine: string[]; kakikaki: string[] }> = {
  // Matic (Form A)
  matic: {
    exterior: ["Kondisi Cat","Cover Bodi & Dek","Rangka & Sasis","Lampu","Spion","Standar"],
    interior: ["Jok","Speedometer / Panel Digital","Stang/Kemudi","Kunci Kontak & Pengaman","Klakson & Sakelar","Handgrip","Grip Gas","Bagasi/Kompartemen"],
    engine:   ["Kondisi Mesin","Suara Mesin","Oli Mesin","CVT","Kopling Sentrifugal","Sistem Pendingin","Aki & Kelistrikan","Knalpot","Starter","Test Drive: Akselerasi CVT"],
    kakikaki: ["Rem Depan","Rem Belakang","Komstir (Bearing Setang)","Bearing Roda","Ban & Velg Depan","Ban & Velg Belakang","Suspensi Depan","Suspensi Belakang","Test Drive: Pengereman & Handling"],
  },
  // Bebek (Form B)
  bebek: {
    exterior: ["Kondisi Cat","Bodi/Cover","Rangka Underbone","Lampu","Spion","Standar"],
    interior: ["Jok","Speedometer","Stang/Kemudi","Kunci Kontak & Pengaman","Klakson & Sakelar","Handgrip","Grip Gas"],
    engine:   ["Kondisi Mesin","Suara Mesin","Oli Mesin","Kopling Otomatis & Perpindahan Gigi Rotary","Engkol / Kick Starter","Sistem Pendingin","Aki & Kelistrikan","Knalpot","Test Drive: Perpindahan Gigi"],
    kakikaki: ["Rem Depan","Rem Belakang","Komstir (Bearing Setang)","Bearing Roda","Ban & Velg Depan","Ban & Velg Belakang","Suspensi Depan","Suspensi Belakang","Rantai & Gir","Test Drive: Pengereman & Handling"],
  },
  // Trail (Form C)
  trail: {
    exterior: ["Kondisi Cat","Bodi/Cover Plastik","Rangka & Sasis","Ground Clearance & Pelindung Mesin","Lampu","Spion","Standar Samping"],
    interior: ["Jok","Speedometer","Stang/Kemudi","Kunci Kontak & Pengaman","Klakson & Sakelar","Handgrip","Grip Gas"],
    engine:   ["Kondisi Mesin","Suara Mesin","Oli Mesin","Kopling Manual","Perpindahan Gigi","Sistem Pendingin","Aki & Kelistrikan","Knalpot","Test Drive: Torsi & Tanjakan"],
    kakikaki: ["Rem Depan","Rem Belakang","Komstir (Bearing Setang)","Bearing Roda","Ban Pacul Depan & Velg Jari","Ban Pacul Belakang & Velg Jari","Suspensi Travel Panjang Depan","Suspensi Travel Panjang Belakang","Rantai & Gir","Test Drive: Handling Off-road"],
  },
  // Sport (Form D)
  sport: {
    exterior: ["Kondisi Cat","Fairing & Aerodinamika","Rangka & Sasis","Lampu","Spion","Standar Samping"],
    interior: ["Jok","Speedometer / Panel Digital","Stang/Kemudi","Kunci Kontak & Pengaman","Klakson & Sakelar","Handgrip","Grip Gas"],
    engine:   ["Kondisi Mesin","Suara Mesin","Oli Mesin","Radiator & Pendingin Cair","Kopling Manual","Perpindahan Gigi","Aki & Kelistrikan","Knalpot","Starter","Test Drive: Akselerasi & Perpindahan Gigi"],
    kakikaki: ["Rem Cakram Depan","Rem Cakram Belakang","Komstir (Bearing Setang)","Bearing Roda","Ban & Velg Depan","Ban & Velg Belakang","Suspensi Depan","Suspensi Belakang","Rantai & Gir","Test Drive: Pengereman & Handling"],
  },
  // Motor umum (bila tipe tak terdeteksi)
  default: {
    exterior: MOTOR_EXTERIOR, interior: MOTOR_INTERIOR, engine: MOTOR_ENGINE, kakikaki: MOTOR_KAKIKAKI,
  },
};


const TABS = ["info","exterior","interior","engine","body","eval"];

// ─── Fitur 1: daftar panel body untuk Body Damage Mapping ──────────────────────
const CAR_PANELS = [
  { panel: "hood", label: "Kap Mesin" }, { panel: "roof", label: "Atap" },
  { panel: "trunk", label: "Bagasi" }, { panel: "bumper_front", label: "Bumper Depan" },
  { panel: "bumper_rear", label: "Bumper Belakang" }, { panel: "door_fl", label: "Pintu Depan Kiri" },
  { panel: "door_fr", label: "Pintu Depan Kanan" }, { panel: "door_rl", label: "Pintu Belakang Kiri" },
  { panel: "door_rr", label: "Pintu Belakang Kanan" }, { panel: "fender_fl", label: "Fender Depan Kiri" },
  { panel: "fender_fr", label: "Fender Depan Kanan" }, { panel: "fender_rl", label: "Fender Belakang Kiri" },
  { panel: "fender_rr", label: "Fender Belakang Kanan" }, { panel: "windshield", label: "Kaca Depan" },
];
const MOTOR_PANELS = [
  { panel: "front_fairing", label: "Fairing Depan" }, { panel: "tank", label: "Tangki" },
  { panel: "seat", label: "Jok" }, { panel: "fender_front", label: "Spakbor Depan" },
  { panel: "fender_rear", label: "Spakbor Belakang" }, { panel: "side_left", label: "Bodi Samping Kiri" },
  { panel: "side_right", label: "Bodi Samping Kanan" }, { panel: "exhaust", label: "Knalpot" },
];
const PANEL_STATUS_OPTIONS = [
  { value: "scratch", label: "Baret/Scratch", color: "bg-blue-100 text-blue-700 border-blue-200" },
  { value: "dent", label: "Penyok/Dent", color: "bg-amber-100 text-amber-700 border-amber-200" },
  { value: "repaint", label: "Cat Ulang/Repaint", color: "bg-violet-100 text-violet-700 border-violet-200" },
  { value: "rust", label: "Karat", color: "bg-orange-100 text-orange-700 border-orange-200" },
  { value: "crack", label: "Retak", color: "bg-pink-100 text-pink-700 border-pink-200" },
  { value: "filler", label: "Dempul", color: "bg-teal-100 text-teal-700 border-teal-200" },
  { value: "accident", label: "Bekas Tabrakan", color: "bg-red-100 text-red-700 border-red-200" },
];
// Warna marker pada diagram sesuai status titik.
const STATUS_HEX: Record<string, string> = {
  scratch: "#3b82f6", dent: "#f59e0b", repaint: "#8b5cf6", rust: "#f97316", crack: "#ec4899", filler: "#14b8a6", accident: "#ef4444",
};

// ─── Penilaian (MANUAL — inspektor menilai tiap kategori, poin revisi #10) ──────
// Skala A–E. Skor Keseluruhan = rata-rata grade 4 kategori (Eksterior, Interior,
// Mesin, Kaki-kaki). Ambang verdict "baik" ada di GRADE_LABEL (poin #36).
const GRADE_NUM: Record<string, number> = { A: 5, B: 4, C: 3, D: 2, E: 1 };
const numToGrade = (n: number) =>
  n >= 4.5 ? "A" : n >= 3.5 ? "B" : n >= 2.5 ? "C" : n >= 1.5 ? "D" : "E";

// Skor keseluruhan otomatis dari 4 grade kategori yang diisi manual.
const computeOverall = (...grades: string[]): string => {
  const nums = grades.map((g) => GRADE_NUM[g]).filter((n) => n != null);
  if (nums.length === 0) return "-";
  return numToGrade(nums.reduce((a, b) => a + b, 0) / nums.length);
};

// Item KRITIS (keselamatan/struktural): bila kurang/rusak, muncul PERINGATAN (informasional).
const CRITICAL_KEYWORDS = ["sistem pengereman", "kampas rem", "bullhead", "apron", "rangka & sasis", "bekas banjir", "bekas tabrakan", "sabuk pengaman", "airbag"];
const isCriticalLabel = (label: string) => CRITICAL_KEYWORDS.some((k) => (label || "").toLowerCase().includes(k));
const criticalFailures = (...groups: any[][]): { label: string; status: string }[] => {
  const out: { label: string; status: string }[] = [];
  groups.forEach((items) => (items || []).forEach((it) => {
    if (isCriticalLabel(it.label) && (it.status === "rusak" || it.status === "kurang")) {
      out.push({ label: it.label, status: it.status });
    }
  }));
  return out;
};

const GRADE_COLOR: Record<string, string> = {
  A: "text-green-600", B: "text-blue-600", C: "text-yellow-600", D: "text-orange-600", E: "text-red-600",
};
const GRADE_LABEL: Record<string, string> = {
  A: "Sangat Baik", B: "Baik", C: "Cukup", D: "Kurang", E: "Buruk", "-": "Belum dinilai",
};


// ─── Fitur 2: validasi VIN (mirror backend) ────────────────────────────────────
const validateVinClient = (vin: string): string | null => {
  const v = (vin || "").trim().toUpperCase();
  if (v.length === 0) return null; // kosong = belum diisi (tidak error sampai disimpan)
  if (v.length !== 17) return "VIN harus tepat 17 karakter.";
  if (/[IOQ]/.test(v)) return "VIN tidak boleh mengandung huruf I, O, atau Q.";
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) return "VIN hanya boleh huruf (kecuali I,O,Q) dan angka.";
  return null;
};
// Tabel WMI ada di src/data/wmi.ts (identik dengan backend).
const decodeWmiClient = (vin: string): string | null => decodeWMI(vin);

// ─── Main Component ───────────────────────────────────────────────────────────
// Ubah nomor lokal (mis. 0812..) ke format internasional untuk wa.me
const waNumber = (phone: string) => {
    let d = String(phone || "").replace(/\D/g, "");
    if (d.startsWith("0")) d = "62" + d.slice(1);
    else if (!d.startsWith("62")) d = "62" + d;
    return d;
};

export default function InspectorInspection() {
    const { bookingId } = useParams();
    const navigate = useNavigate();
    const rupiah = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);
    const [booking, setBooking] = useState<any>(null);
    // Master merek/model/varian (dipilih inspektor) + kategori utk validasi #6
    const [brandList, setBrandList] = useState<any[]>([]);
    const [modelList, setModelList] = useState<any[]>([]);
    const [variantList, setVariantList] = useState<any[]>([]);
    const [catList, setCatList] = useState<any[]>([]);
    const isMotor = booking?.vehicle_type === 'motor';
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    // Alasan inspeksi gagal dimulai (mis. jadwal sudah terlewat / belum dibayar).
    // Bila terisi, formulir TIDAK ditampilkan agar inspektor tidak mengisi data
    // yang tidak akan bisa disimpan.
    const [startError, setStartError] = useState<string | null>(null);
    // Status inspeksi dari server. Laporan yang sudah dikirim (pending_review)
    // atau sudah diverifikasi (completed) dibuka dalam mode LIHAT SAJA — server
    // juga menolak perubahan pada status tersebut.
    const [inspectionStatus, setInspectionStatus] = useState<string | null>(null);
    const isLocked = inspectionStatus === 'pending_review' || inspectionStatus === 'completed';

    const [activeTab, setActiveTab] = useState("info");
    // Track which checklist tabs have been submitted (to show errors)
    const [touchedTabs, setTouchedTabs] = useState<Set<string>>(new Set());

    const [damagePoints, setDamagePoints] = useState<{ x: number; y: number; note: string; id: string; status: string; view?: string }[]>([]);
    const [bodyView, setBodyView] = useState<string>('atas'); // #27 tampak diagram aktif
    const svgRef = useRef<SVGSVGElement>(null);

    const [inspectionId, setInspectionId] = useState<string | null>(null);
    const [exteriorPhotos, setExteriorPhotos] = useState<{ front: string; rear: string; left: string; right: string; perspective_fl: string; perspective_br: string }>({ front: "", rear: "", left: "", right: "", perspective_fl: "", perspective_br: "" });
    const [uploadingSide, setUploadingSide] = useState<string>("");
    const [repairItems, setRepairItems] = useState<{ part: string; cost: string }[]>([]);
    const [vin, setVin] = useState("");
    const [vinHistory, setVinHistory] = useState<{ count: number; items: any[] } | null>(null);
    const [samsatStatus, setSamsatStatus] = useState("");
    const [samsatScreenshot, setSamsatScreenshot] = useState("");
    const [uploadingSamsat, setUploadingSamsat] = useState(false);
    const [workshops, setWorkshops] = useState<any[]>([]);

    const [recommendedWorkshops, setRecommendedWorkshops] = useState<number[]>([]);
    const [diagramSettings, setDiagramSettings] = useState<Record<string, string>>({});
    const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== "undefined" ? navigator.onLine : true);
    const [draftSavedAt, setDraftSavedAt] = useState<Date | null>(null);
    const [inspectionData, setInspectionData] = useState<any>({
        plate_number: "",
        brand: "",
        car_brand_id: "",
        car_model_id: "",
        car_variant_id: "",
        variant: "",
        model: "",
        year: "",
        exterior_color: "",
        transmission: "matic",
        odometer: "",
        odometer_unit: "km",
        chassis_number: "",
        engine_number: "",
        tax_valid_until: "",
        vehicle_config: {} as VehicleConfig,
        exterior: CAR_EXTERIOR.map((lbl, i) => ({ id: i, label: lbl, status: 'baik', note: '', images: [] })),
        interior: CAR_INTERIOR.map((lbl, i) => ({ id: i, label: lbl, status: 'baik', note: '', images: [] })),
        engine:   CAR_ENGINE.map((lbl, i)   => ({ id: i, label: lbl, status: 'baik', note: '', images: [] })),
        kakikaki: CAR_KAKIKAKI.map((lbl, i) => ({ id: i, label: lbl, status: 'baik', note: '', images: [] })),
        assessment: {
            scores: { interior: "A", exterior: "A", engine: "A", kakikaki: "A", overall: "A" },
            finalNotes: "",
            recommendation: "",
            priceEstimate: 0
        }
    });

    // ── Saran bengkel otomatis berdasarkan temuan ────────────────────────────
    // Item pemeriksaan yang berstatus "kurang" atau "rusak" dipetakan ke bidang
    // keahlian bengkel, sehingga inspektor langsung melihat bengkel yang relevan
    // tanpa harus menelusuri seluruh daftar.
    const PETA_KEAHLIAN: { spesialisasi: string; kata: RegExp; label: string }[] = [
        { spesialisasi: 'Kelistrikan', label: 'kelistrikan',
          kata: /aki|kelistrikan|lampu|klakson|power window|central lock|speedometer|mid|audio|sensor|inverter|baterai|kabel|solenoid|eps|starter|pengapian|busi|koil/i },
        { spesialisasi: 'AC',          label: 'AC',
          kata: /\bac\b|kisi ac|pendingin kabin|blower/i },
        { spesialisasi: 'Body Repair', label: 'bodi & cat',
          kata: /cat|panel bodi|pintu|kaca|spion|bumper|atap|roof|karat|bodi|banjir|tabrak/i },
        { spesialisasi: 'Kaki-kaki',   label: 'kaki-kaki',
          kata: /rem|kampas|suspensi|shock|ban|velg|tie rod|ball joint|stabilizer|komstir|bearing|kemudi|steering|kolong/i },
        { spesialisasi: 'Mesin',       label: 'mesin & transmisi',
          kata: /mesin|oli|radiator|thermostat|pompa|transmisi|kopling|cvt|knalpot|emisi|gas buang|filter udara|injeksi|turbo|rantai|v-belt|gigi/i },
    ];

    // Bidang keahlian yang dibutuhkan menurut temuan saat ini.
    const keahlianDibutuhkan = (() => {
        const bermasalah: string[] = [];
        (['exterior', 'interior', 'engine', 'kakikaki'] as const).forEach((cat) => {
            (inspectionData[cat] || []).forEach((it: any) => {
                if (it.status === 'kurang' || it.status === 'rusak') bermasalah.push(String(it.label || ''));
            });
        });
        const hasil = new Map<string, string[]>();
        PETA_KEAHLIAN.forEach((p) => {
            const cocok = bermasalah.filter((l) => p.kata.test(l));
            if (cocok.length > 0) hasil.set(p.spesialisasi, cocok);
        });
        return hasil;
    })();

    // Bengkel diurutkan: yang keahliannya sesuai temuan tampil lebih dulu,
    // kemudian bengkel umum, lalu sisanya berdasarkan rating.
    const bengkelTerurut = (() => {
        const cocokSpes = (w: any) => {
            const s = String(w.specialization || '');
            for (const [spes] of keahlianDibutuhkan) {
                if (s.toLowerCase().includes(spes.toLowerCase())) return spes;
            }
            return null;
        };
        return [...workshops]
            .map((w) => ({ ...w, _cocok: cocokSpes(w) }))
            .sort((a, b) => {
                if (!!a._cocok !== !!b._cocok) return a._cocok ? -1 : 1;
                return Number(b.rating || 0) - Number(a.rating || 0);
            });
    })();

    // ─── Init ──────────────────────────────────────────────────────────────────
    useEffect(() => {
        const init = async () => {
            // Reset state agar data inspeksi sebelumnya tidak nyangkut saat
            // berpindah ke inspeksi/booking lain.
            setDamagePoints([]);
            setExteriorPhotos({ front: "", rear: "", left: "", right: "", perspective_fl: "", perspective_br: "" });
            setRepairItems([]);
            setStartError(null);
            setInspectionId(null);
            setInspectionStatus(null);
            setIsLoading(true);
            try {
                const bookingRes = await api.get(`/bookings/${bookingId}`);
                const bData = bookingRes.data;
                setBooking(bData);

                // (#12) Ambil daftar bengkel (sesuai kota & jenis kendaraan) untuk dipilih inspektor.
                try {
                    const params = new URLSearchParams();
                    if (bData.city_id) params.append('city_id', String(bData.city_id));
                    // Saring juga menurut jenis kendaraan: bengkel khusus motor tidak
                    // relevan untuk inspeksi mobil, dan sebaliknya. Bengkel bertanda
                    // "semua" tetap ikut karena melayani keduanya (lihat getWorkshops).
                    if (bData.vehicle_type) params.append('vehicle_type', String(bData.vehicle_type));
                    const wsRes = await api.get(`/master/workshops${params.toString() ? '?' + params.toString() : ''}`);
                    setWorkshops(Array.isArray(wsRes.data) ? wsRes.data : []);
                } catch { setWorkshops([]); }

                // (#10) Ambil gambar diagram bodi yang diatur admin (jika ada).
                try {
                    const setRes = await api.get('/master/settings');
                    setDiagramSettings(setRes.data || {});
                } catch { /* pakai diagram bawaan */ }

                const isMotor = bData.vehicle_type === 'motor';
                // Pilih FORM motor sesuai tipe/paket (Matic/Bebek/Trail/Sport); mobil pakai list mobil
                const mForm = MOTOR_FORMS[motorTypeFromCategory(bData?.category_name || '') || 'default'] || MOTOR_FORMS.default;
                const defExt  = (isMotor ? mForm.exterior : CAR_EXTERIOR).map((lbl, i) => ({ id: i, label: lbl, status: 'baik', note: '', images: [] }));
                const defInt  = (isMotor ? mForm.interior : CAR_INTERIOR).map((lbl, i) => ({ id: i, label: lbl, status: 'baik', note: '', images: [] }));
                const defEng  = (isMotor ? mForm.engine   : CAR_ENGINE).map((lbl, i)   => ({ id: i, label: lbl, status: 'baik', note: '', images: [] }));
                const defKaki = (isMotor ? mForm.kakikaki : CAR_KAKIKAKI).map((lbl, i) => ({ id: i, label: lbl, status: 'baik', note: '', images: [] }));

                const startRes = await api.post(`/inspections/${bookingId}/start`);
                const id = startRes.data.id || startRes.data.insertId;
                if (!id) throw new Error("No inspection ID returned");
                setInspectionId(id.toString());

                if (startRes.data.data) {
                    const d = startRes.data.data;
                    setInspectionStatus(d.status || null);
                    const parse = (v: any, fb: any) => {
                        if (!v) return fb;
                        if (typeof v === 'string') { try { return JSON.parse(v); } catch { return fb; } }
                        return v;
                    };
                    const loadedCfg: VehicleConfig = parse(d.vehicle_config, {});
                    // #1 standarisasi per bodi: set otomatis dari kategori/paket booking
                    if (!loadedCfg.bodytype && bData?.category_name) {
                        const bt = bodyTypeFromCategory(bData.category_name);
                        if (bt) loadedCfg.bodytype = bt;
                    }
                    // Standarisasi motor: transmisi otomatis dari kategori (Matic/Bebek/Sport/Trail)
                    if (isMotor && !loadedCfg.transmission && bData?.category_name) {
                        const mt = motorTransmissionFromCategory(bData.category_name);
                        if (mt) loadedCfg.transmission = mt;
                    }
                    // Standarisasi motor: TIPE/FORM otomatis dari kategori (Matic=A, Bebek=B, Trail=C, Sport=D)
                    if (isMotor && !loadedCfg.motortype && bData?.category_name) {
                        const mtype = motorTypeFromCategory(bData.category_name);
                        if (mtype) loadedCfg.motortype = mtype;
                    }
                    const mergedLists = mergeConditional({
                        exterior: parse(d.exterior_checklist, defExt),
                        interior: parse(d.interior_checklist, defInt),
                        engine:   parse(d.engine_checklist,   defEng),
                        kakikaki: parse(d.kakikaki_checklist, defKaki),
                    }, loadedCfg, isMotor);
                    setInspectionData({
                        // Fallback ke data booking (bData, bukan state `booking` yang
                        // belum ter-update di dalam fungsi ini).
                        plate_number:   d.plate_number   || bData.plate_number || "",
                        brand:          d.brand          || bData.brand_name || "",
                        model:          d.model          || bData.model_name || "",
                        car_brand_id:   d.car_brand_id   ? String(d.car_brand_id)   : "",
                        car_model_id:   d.car_model_id   ? String(d.car_model_id)   : "",
                        car_variant_id: d.car_variant_id ? String(d.car_variant_id) : "",
                        variant:        d.variant        || "",
                        year:           d.year           || "",
                        exterior_color: d.exterior_color || "",
                        transmission:   d.transmission   || loadedCfg.transmission || (isMotor ? "manual" : "matic"),
                        odometer:       d.odometer       || "",
                        odometer_unit:  d.odometer_unit  || "km",
                        chassis_number: d.chassis_number || "",
                        engine_number:  d.engine_number  || "",
                        tax_valid_until: d.tax_valid_until ? d.tax_valid_until.split('T')[0] : "",
                        vehicle_config: loadedCfg,
                        exterior: mergedLists.exterior,
                        interior: mergedLists.interior,
                        engine:   mergedLists.engine,
                        kakikaki: mergedLists.kakikaki,
                        assessment: {
                            scores: {
                                interior: d.interior_score || "A",
                                exterior: d.exterior_score || "A",
                                engine:   d.engine_score   || "A",
                                kakikaki: d.kakikaki_score || "A",
                                overall:  d.overall_score  || "A",
                            },
                            finalNotes:    d.notes            || "",
                            recommendation: d.recommendations || "",
                            priceEstimate:  d.estimated_price || 0,
                        }
                    });
                    const bd = parse(d.body_diagram, []);
                    setDamagePoints(Array.isArray(bd) ? bd.map((p: any) => ({ ...p, status: p.status || "dent", note: p.note || "" })) : []);
                    // Muat foto sisi kendaraan (disimpan di kolom images)
                    const photos = parse(d.images, null);
                    if (photos && typeof photos === 'object' && !Array.isArray(photos)) {
                        setExteriorPhotos({
                            front: photos.front || "",
                            rear:  photos.rear  || "",
                            left:  photos.left  || "",
                            right: photos.right || "",
                            perspective_fl: photos.perspective_fl || "",
                            perspective_br: photos.perspective_br || "",
                        });
                    }
                    // Muat daftar estimasi biaya perbaikan
                    const repairs = parse(d.repair_items, []);
                    if (Array.isArray(repairs)) {
                        setRepairItems(repairs.map((r: any) => ({ part: r.part || "", cost: String(r.cost ?? "") })));
                    }
                    // Fitur 2: muat VIN
                    setVin(d.vin || d.chassis_number || "");
                    // Verifikasi Samsat
                    setSamsatStatus(d.samsat_status && d.samsat_status !== "belum_dicek" ? d.samsat_status : "");
                    setSamsatScreenshot(d.samsat_screenshot || "");
                    // (#12) Bengkel rekomendasi tersimpan
                    const rw = parse(d.recommended_workshops, []);
                    setRecommendedWorkshops(Array.isArray(rw) ? rw.map((x: any) => Number(x)).filter(Boolean) : []);
                } else {
                    // Inspeksi BARU (belum ada data tersimpan): mulai dari form
                    // BERSIH agar data inspeksi sebelumnya tidak ikut terbawa.
                    // Standarisasi otomatis dari paket booking diterapkan SEJAK AWAL
                    // (sama seperti saat memuat inspeksi tersimpan): jenis bodi untuk
                    // mobil, transmisi & tipe/form untuk motor, lalu checklist digabung
                    // dengan item kondisional yang berlaku.
                    const newCfg: VehicleConfig = {};
                    const catNm = bData?.category_name || '';
                    const bt = bodyTypeFromCategory(catNm);
                    if (bt) newCfg.bodytype = bt;
                    if (isMotor) {
                        const mt = motorTransmissionFromCategory(catNm);
                        if (mt) newCfg.transmission = mt;
                        const mtype = motorTypeFromCategory(catNm);
                        if (mtype) newCfg.motortype = mtype;
                    }
                    const newLists = mergeConditional(
                        { exterior: defExt, interior: defInt, engine: defEng, kakikaki: defKaki },
                        newCfg, isMotor
                    );
                    setInspectionData({
                        plate_number:    bData.plate_number || "",
                        brand:           bData.brand_name || "",
                        model:           bData.model_name || "",
                        car_brand_id:    "",
                        car_model_id:    "",
                        car_variant_id:  "",
                        variant:         "",
                        year:            "",
                        exterior_color:  "",
                        transmission:    newCfg.transmission || (isMotor ? "manual" : "matic"),
                        odometer:        "",
                        odometer_unit:   "km",
                        chassis_number:  "",
                        engine_number:   "",
                        tax_valid_until: "",
                        vehicle_config:  newCfg,
                        exterior: newLists.exterior,
                        interior: newLists.interior,
                        engine:   newLists.engine,
                        kakikaki: newLists.kakikaki,
                        assessment: {
                            scores: { interior: "A", exterior: "A", engine: "A", kakikaki: "A", overall: "A" },
                            finalNotes: "",
                            recommendation: "",
                            priceEstimate: 0,
                        }
                    });
                    setDamagePoints([]);
                    setVin("");
                    setSamsatStatus("");
                    setSamsatScreenshot("");
                }
            } catch (err: any) {
                const msg = err.response?.data?.message || err.message;
                setStartError(msg);
                toast.error(`Gagal memuat inspeksi: ${msg}`);
            } finally {
                setIsLoading(false);
            }
        };
        init();
    }, [bookingId]);

    // ─── Helpers ───────────────────────────────────────────────────────────────
    const updateList = (type: 'exterior' | 'interior' | 'engine' | 'kakikaki', id: number, field: string, value: any) => {
        setInspectionData((prev: any) => ({
            ...prev,
            [type]: prev[type].map((item: any) => item.id === id ? { ...item, [field]: value } : item)
        }));
    };

    // Kompresi foto di sisi klien sebelum upload: resize maks 1600px, JPEG q80.
    // Foto kamera HP 8-12MB jadi ~0.5-1MB -> upload dari lapangan jauh lebih cepat.
    // Fail-safe total: error/format aneh -> pakai file asli (server tetap kompres via sharp).
    const compressImage = (file: File): Promise<File> => new Promise((resolve) => {
        try {
            if (!file.type.startsWith('image/') || file.type === 'image/gif') return resolve(file);
            const objectUrl = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(objectUrl);
                const MAX = 1600;
                const { width, height } = img;
                if ((width <= MAX && height <= MAX) && file.size < 600 * 1024) return resolve(file);
                const scale = Math.min(1, MAX / Math.max(width, height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(width * scale));
                canvas.height = Math.max(1, Math.round(height * scale));
                const ctx = canvas.getContext('2d');
                if (!ctx) return resolve(file);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => {
                    if (!blob || blob.size >= file.size) return resolve(file);
                    resolve(new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }));
                }, 'image/jpeg', 0.8);
            };
            img.onerror = () => { URL.revokeObjectURL(objectUrl); resolve(file); };
            img.src = objectUrl;
        } catch { resolve(file); }
    });

    // Berapa foto sedang diunggah per item (untuk placeholder spinner di grid)
    const [uploadingCount, setUploadingCount] = useState<Record<string, number>>({});

    // Append via functional update agar aman saat beberapa upload berjalan beruntun
    const appendImage = (type: string, id: number, url: string) => {
        setInspectionData((prev: any) => ({
            ...prev,
            [type]: prev[type].map((it: any) => it.id === id
                ? { ...it, images: [...(it.images || []), { url, caption: '' }].slice(0, 6) }
                : it)
        }));
    };

    // Upload BANYAK foto sekaligus (input multiple), berurutan + progresif
    const handleUploadFiles = async (type: string, id: number, files: File[]) => {
        const current = inspectionData[type].find((i: any) => i.id === id);
        const key = `${type}-${id}`;
        const pending = uploadingCount[key] || 0;
        const slots = 6 - (current?.images || []).length - pending;
        if (slots <= 0) { toast.error("Maksimal 6 foto per bagian."); return; }
        const list = files.slice(0, slots);
        if (files.length > slots) toast.info(`Hanya ${slots} foto lagi yang bisa ditambahkan (maks. 6 per bagian).`);
        setUploadingCount(p => ({ ...p, [key]: (p[key] || 0) + list.length }));
        for (const f of list) {
            try {
                const small = await compressImage(f);
                const formData = new FormData();
                formData.append('inspection_image', small);
                const res = await api.post(`/inspections/upload`, formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                appendImage(type, id, res.data.filePath);
            } catch {
                toast.error(`Gagal mengunggah ${f.name}.`);
            } finally {
                setUploadingCount(p => ({ ...p, [key]: Math.max(0, (p[key] || 0) - 1) }));
            }
        }
    };

    // (#9) Ubah keterangan (caption) tiap foto
    const updateImageCaption = (type: 'exterior' | 'interior' | 'engine' | 'kakikaki', id: number, idx: number, caption: string) => {
        const current = inspectionData[type].find((i: any) => i.id === id);
        const imgs = [...(current?.images || [])].map((im: any, i: number) => {
            if (i !== idx) return im;
            const url = typeof im === 'string' ? im : im?.url;
            return { url, caption };
        });
        updateList(type, id, 'images', imgs);
    };

    const handleRemoveImage = (type: 'exterior' | 'interior' | 'engine' | 'kakikaki', id: number, idx: number) => {
        const current = inspectionData[type].find((i: any) => i.id === id);
        const newImages = [...(current?.images || [])];
        newImages.splice(idx, 1);
        updateList(type, id, 'images', newImages);
    };

    // Upload / hapus VIDEO untuk item tertentu (mis. Suara Mesin)
    const handleUploadVideo = async (type: string, id: number, file: File) => {
        if (file.size > 50 * 1024 * 1024) { toast.error("Ukuran video maksimal 50MB."); return; }
        const formData = new FormData();
        formData.append('inspection_video', file);
        const tId = toast.loading("Mengunggah video…");
        try {
            const res = await api.post(`/inspections/upload-video`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            updateList(type as any, id, 'video', res.data.filePath);
            toast.success("Video terunggah.", { id: tId });
        } catch {
            toast.error("Gagal mengunggah video.", { id: tId });
        }
    };
    const handleRemoveVideo = (type: string, id: number) => {
        updateList(type as any, id, 'video', '');
    };

    // Upload foto sisi kendaraan (depan/belakang/kiri/kanan)
    const handleUploadExterior = async (side: keyof typeof exteriorPhotos, file: File) => {
        setUploadingSide(side);
        const small = await compressImage(file);
        const formData = new FormData();
        formData.append('inspection_image', small);
        try {
            const res = await api.post(`/inspections/upload`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            setExteriorPhotos(prev => ({ ...prev, [side]: res.data.filePath }));
        } catch {
            toast.error("Gagal mengunggah foto.");
        } finally {
            setUploadingSide("");
        }
    };

    // Estimasi biaya perbaikan (daftar part + biaya)
    const addRepairItem = () => setRepairItems(prev => [...prev, { part: "", cost: "" }]);

    // Update konfigurasi unit -> checklist menyesuaikan (item kondisional)
    const updateConfig = (key: string, val: string) => {
        setInspectionData((prev: any) => {
            const cfg = { ...(prev.vehicle_config || {}), [key]: val };
            const merged = mergeConditional(
                { exterior: prev.exterior, interior: prev.interior, engine: prev.engine, kakikaki: prev.kakikaki },
                cfg, isMotor
            );
            const extra: any = key === 'transmission' ? { transmission: val } : {};
            return { ...prev, ...extra, vehicle_config: cfg, exterior: merged.exterior, interior: merged.interior, engine: merged.engine, kakikaki: merged.kakikaki };
        });
    };

    // Tambah item custom ke sebuah kategori
    const [addItemCat, setAddItemCat] = useState<null | 'exterior' | 'interior' | 'engine' | 'kakikaki'>(null);
    const [newItemLabel, setNewItemLabel] = useState("");
    const addCustomItem = (cat: 'exterior' | 'interior' | 'engine' | 'kakikaki') => {
        setNewItemLabel("");
        setAddItemCat(cat);
    };
    const confirmAddItem = () => {
        const label = newItemLabel.trim();
        if (!label || !addItemCat) return;
        const cat = addItemCat;
        setInspectionData((prev: any) => ({
            ...prev,
            [cat]: [...prev[cat], { id: `custom_${Date.now()}`, label, status: 'baik', note: '', images: [], custom: true }],
        }));
        setAddItemCat(null);
        setNewItemLabel("");
    };

    // Hapus item (hanya untuk item custom)
    const removeItem = async (cat: 'exterior' | 'interior' | 'engine' | 'kakikaki', id: any) => {
        const ok = await confirmDialog({ title: "Hapus Item", description: "Hapus item pemeriksaan ini?", confirmText: "Hapus", destructive: true });
        if (!ok) return;
        setInspectionData((prev: any) => ({ ...prev, [cat]: prev[cat].filter((it: any) => it.id !== id) }));
    };
    const updateRepairItem = (idx: number, field: 'part' | 'cost', value: string) =>
        setRepairItems(prev => prev.map((r, i) => i === idx ? { ...r, [field]: value } : r));
    const removeRepairItem = (idx: number) =>
        setRepairItems(prev => prev.filter((_, i) => i !== idx));
    const repairTotal = repairItems.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);

    const handleUploadSamsat = async (file: File) => {
        setUploadingSamsat(true);
        const small = await compressImage(file);
        const formData = new FormData();
        formData.append('inspection_image', small);
        try {
            const res = await api.post(`/inspections/upload`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            setSamsatScreenshot(res.data.filePath);
            toast.success("Screenshot Samsat terunggah.");
        } catch {
            toast.error("Gagal mengunggah screenshot.");
        } finally {
            setUploadingSamsat(false);
        }
    };

    const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
        if (!svgRef.current) return;
        const rect = svgRef.current.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        setDamagePoints(prev => [...prev, { x, y, note: "", id: Date.now().toString(), status: "dent", view: bodyView }]);
    };

    // ─── Validation ────────────────────────────────────────────────────────────
    const validateInfoKendaraan = () => {
        const fields: [string, string][] = [
            ['plate_number',   'Plat Nomor'],
            ['engine_number',  'Nomor Mesin'],
            ['tax_valid_until','Pajak Berlaku'],
        ];
        for (const [key, label] of fields) {
            if (!inspectionData[key]?.toString().trim()) {
                toast.error(`${label} tidak boleh kosong`);
                setActiveTab("info");
                return false;
            }
        }
        if (inspectionData.odometer === '' || inspectionData.odometer === null || inspectionData.odometer === undefined) {
            toast.error("Odometer tidak boleh kosong");
            setActiveTab("info");
            return false;
        }
        // (#7) VIN wajib diverifikasi & valid
        const vinErr = validateVinClient(vin);
        if (vinErr) {
            toast.error(`VIN wajib diverifikasi: ${vinErr}`);
            setActiveTab("info");
            return false;
        }
        // (#8) Status Samsat wajib dipilih (tidak boleh "belum dicek")
        if (samsatStatus !== 'valid' && samsatStatus !== 'tidak_valid') {
            toast.error("Status Samsat wajib dipilih: Valid atau Tidak Valid.");
            setActiveTab("info");
            return false;
        }
        return true;
    };

    const validateChecklist = (type: 'exterior' | 'interior' | 'engine' | 'kakikaki') => {
        const tabName = type;
        const items: any[] = inspectionData[type];
        const invalids = items.filter(item => item.status !== 'na' && ((item.status !== 'tidak_diperiksa' && !item.images?.length) || !item.note?.trim()));
        if (invalids.length > 0) {
            setTouchedTabs(prev => new Set([...prev, tabName]));
            const names = invalids.slice(0, 3).map((i: any) => i.label).join(', ');
            toast.error(`Lengkapi foto & catatan: ${names}${invalids.length > 3 ? `, +${invalids.length - 3} lainnya` : ''}`);
            setActiveTab(tabName);
            return false;
        }
        return true;
    };

    const validateAll = () => {
        if (!validateInfoKendaraan()) return false;
        if (!validateExteriorPhotos()) return false;
        if (!validateChecklist('exterior')) return false;
        if (!validateChecklist('interior')) return false;
        if (!validateChecklist('engine'))   return false;
        if (!validateChecklist('kakikaki')) return false;
        return true;
    };

    const validateExteriorPhotos = () => {
        const sides: [keyof typeof exteriorPhotos, string][] = [
            ['front', 'Tampak Depan'], ['rear', 'Tampak Belakang'],
            ['left', 'Tampak Kiri'], ['right', 'Tampak Kanan'],
        ];
        const missing = sides.filter(([k]) => !exteriorPhotos[k]).map(([, label]) => label);
        if (missing.length > 0) {
            toast.error(`Foto kendaraan wajib dilengkapi: ${missing.join(', ')}`);
            return false;
        }
        return true;
    };

    // Pindah tab (Selanjutnya/Sebelumnya di bawah form): gulir ke atas kartu form
    // supaya tab berikutnya terlihat dari awal.
    const kartuFormRef = useRef<HTMLDivElement>(null);
    useEffect(() => { gulirKeAtasElemen(kartuFormRef.current); }, [activeTab]);

    // ─── Navigation with validation ────────────────────────────────────────────
    const handleNext = () => {
        const currIdx = TABS.indexOf(activeTab);
        // Mode lihat saja: cukup berpindah tab tanpa validasi.
        if (isLocked) {
            if (currIdx < TABS.length - 1) setActiveTab(TABS[currIdx + 1]);
            return;
        }

        // Validate before leaving each tab
        if (activeTab === 'info' && !validateInfoKendaraan()) return;
        if (activeTab === 'info' && !validateExteriorPhotos()) return;

        // Mark checklist tabs as touched when leaving them
        if (['exterior', 'interior', 'engine', 'kakikaki'].includes(activeTab)) {
            setTouchedTabs(prev => new Set([...prev, activeTab]));
            if (!validateChecklist(activeTab as any)) return;
        }

        if (currIdx < TABS.length - 1) setActiveTab(TABS[currIdx + 1]);
    };

    const buildPayload = () => ({
        plate_number:       inspectionData.plate_number,
        brand:              inspectionData.brand,
        model:              inspectionData.model,
        variant:            inspectionData.variant,
        car_brand_id:       inspectionData.car_brand_id ? Number(inspectionData.car_brand_id) : null,
        car_model_id:       inspectionData.car_model_id ? Number(inspectionData.car_model_id) : null,
        car_variant_id:     inspectionData.car_variant_id ? Number(inspectionData.car_variant_id) : null,
        year:               inspectionData.year ? Number(inspectionData.year) : null,
        exterior_color:     inspectionData.exterior_color,
        transmission:       inspectionData.transmission,
        odometer:           inspectionData.odometer,
        odometer_unit:      inspectionData.odometer_unit || "km",
        chassis_number:     vin.trim().toUpperCase(),
        engine_number:      inspectionData.engine_number,
        tax_valid_until:    inspectionData.tax_valid_until,
        exterior_checklist: inspectionData.exterior,
        interior_checklist: inspectionData.interior,
        engine_checklist:   inspectionData.engine,
        kakikaki_checklist: inspectionData.kakikaki,
        vehicle_config:     inspectionData.vehicle_config,
        body_diagram:       damagePoints,
        images:             exteriorPhotos,
        repair_items:       repairItems
                                .filter(r => r.part.trim() !== "")
                                .map(r => ({ part: r.part.trim(), cost: Number(r.cost) || 0 })),
        interior_score:     inspectionData.assessment.scores.interior,
        exterior_score:     inspectionData.assessment.scores.exterior,
        engine_score:       inspectionData.assessment.scores.engine,
        kakikaki_score:     inspectionData.assessment.scores.kakikaki,
        overall_score:      inspectionData.assessment.scores.overall,
        notes:              inspectionData.assessment.finalNotes,
        recommendations:    inspectionData.assessment.recommendation,
        estimated_price:    inspectionData.assessment.priceEstimate,
        vin:                vin.trim().toUpperCase(),
        samsat_status:      samsatStatus,
        samsat_screenshot:  samsatScreenshot,
        recommended_workshops: recommendedWorkshops,
    });

    // Master merek/model/varian utk dropdown identitas kendaraan (dipilih inspektor).
    useEffect(() => {
        if (!booking?.vehicle_type) return;
        masterService.getBrands(booking.vehicle_type).then(setBrandList).catch(() => {});
        masterService.getCategories?.(booking.vehicle_type).then(setCatList).catch(() => {});
    }, [booking?.vehicle_type]);
    useEffect(() => {
        if (inspectionData.car_brand_id) {
            masterService.getModels(inspectionData.car_brand_id).then(setModelList).catch(() => setModelList([]));
        } else { setModelList([]); }
    }, [inspectionData.car_brand_id]);
    useEffect(() => {
        if (inspectionData.car_model_id) {
            masterService.getVariants(inspectionData.car_model_id).then(setVariantList).catch(() => setVariantList([]));
        } else { setVariantList([]); }
    }, [inspectionData.car_model_id]);

    // Validasi #6: kategori model asli vs paket yang dipesan customer.
    const selectedModel = modelList.find((m: any) => String(m.id) === String(inspectionData.car_model_id));
    const modelCatId = selectedModel?.category_id ?? null;
    const bookedCatId = booking?.category_id ?? null;
    const catMismatch = !!(modelCatId && bookedCatId && String(modelCatId) !== String(bookedCatId));
    // Model dibatasi sesuai paket yang dipesan (SUV -> hanya model SUV, dst).
    const filteredModels = bookedCatId
        ? modelList.filter((m: any) => String(m.category_id) === String(bookedCatId))
        : modelList;
    const catName = (id: any) => catList.find((c: any) => String(c.id) === String(id))?.name || '-';

    // Skor kategori diisi MANUAL. Skor Keseluruhan = rata-rata 4 grade kategori (otomatis).
    useEffect(() => {
        const s = inspectionData.assessment.scores;
        const overall = computeOverall(s.exterior, s.interior, s.engine, s.kakikaki);
        if (s.overall !== overall) {
            setInspectionData((prev: any) => ({
                ...prev,
                assessment: { ...prev.assessment, scores: { ...prev.assessment.scores, overall } }
            }));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inspectionData.assessment.scores.exterior, inspectionData.assessment.scores.interior, inspectionData.assessment.scores.engine, inspectionData.assessment.scores.kakikaki]);

    // Riwayat kendaraan: cek apakah VIN/rangka ini pernah diinspeksi (debounce).
    useEffect(() => {
        const v = vin.trim().toUpperCase();
        if (v.length < 6) { setVinHistory(null); return; }
        const t = setTimeout(async () => {
            try {
                const res = await api.get(`/inspections/vin-history`, { params: { q: v, exclude: inspectionId || undefined } });
                setVinHistory(res.data);
            } catch { setVinHistory(null); }
        }, 800);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [vin, inspectionId]);

    // Fitur 4: auto-simpan draf ke IndexedDB tiap ada perubahan (debounce).
    useEffect(() => {
        if (!inspectionId || isLocked) return;
        const t = setTimeout(() => {
            saveDraft(inspectionId, buildPayload(), "pending");
            setDraftSavedAt(new Date());
        }, 1500);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inspectionId, isLocked, inspectionData, damagePoints, exteriorPhotos, repairItems, vin, samsatStatus, samsatScreenshot, recommendedWorkshops]);

    // Fitur 4: pantau status online; saat kembali online, sinkron draf pending.
    useEffect(() => {
        const flushPending = async () => {
            const pending = await getPendingDrafts();
            if (pending.length === 0) return;
            let ok = 0;
            for (const d of pending) {
                try {
                    await api.put(`/inspections/${d.id}`, d.payload);
                    await markSynced(d.id);
                    ok++;
                } catch (e: any) {
                    // Ditolak permanen (laporan terkunci / bukan milik / tidak ada):
                    // buang dari antrean agar tidak dicoba terus-menerus.
                    if ([403, 404, 409].includes(e?.response?.status)) await markSynced(d.id);
                    /* selain itu tetap pending, coba lagi nanti */
                }
            }
            if (ok > 0) toast.success(`${ok} draf inspeksi tersinkron ke server.`);
        };
        const onOnline = () => { setIsOnline(true); flushPending(); };
        const onOffline = () => setIsOnline(false);
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);
        return () => {
            window.removeEventListener("online", onOnline);
            window.removeEventListener("offline", onOffline);
        };
    }, []);

    const handleSaveDraft = async () => {
        if (!inspectionId) return toast.error("Sesi belum terinisialisasi, coba refresh.");
        // Draf boleh disimpan walau data belum lengkap; kelengkapan baru diperiksa saat laporan dikirim.
        setIsSaving(true);
        try {
            await api.put(`/inspections/${inspectionId}`, buildPayload());
            await markSynced(inspectionId);
            toast.success("Draf berhasil disimpan!");
        } catch (e: any) {
            // Fitur 4: bila gagal (mis. offline), draf sudah tersimpan lokal & akan disinkronkan.
            await saveDraft(inspectionId, buildPayload(), "pending");
            if (!navigator.onLine) {
                toast.warning("Sedang offline. Draf tersimpan lokal & akan disinkronkan saat online.");
            } else {
                toast.error(e.response?.data?.message || "Gagal menyimpan draf.");
            }
        } finally {
            setIsSaving(false);
        }
    };

    const handleFinish = async () => {
        if (!inspectionId) return toast.error("Sesi belum terinisialisasi, coba refresh.");
        if (!validateAll()) return;
        setIsSaving(true);
        try {
            await api.put(`/inspections/${inspectionId}`, buildPayload());
            await api.post(`/inspections/${inspectionId}/complete`);
            toast.success("Inspeksi Berhasil Diselesaikan!");
            navigate("/inspector/bookings");
        } catch (e: any) {
            toast.error(e.response?.data?.message || "Gagal menyelesaikan inspeksi.");
        } finally {
            setIsSaving(false);
        }
    };

    // ─── Progress indicator ────────────────────────────────────────────────────
    const getTabProgress = (type: 'exterior' | 'interior' | 'engine' | 'kakikaki') => {
        const items: any[] = inspectionData[type];
        const done = items.filter(i => i.status === 'na' || ((i.status === 'tidak_diperiksa' || i.images?.length > 0) && i.note?.trim())).length;
        return { done, total: items.length };
    };

    const _isMtr = booking?.vehicle_type === 'motor';
    const _catNm = booking?.category_name || '';
    const _cfg: any = inspectionData.vehicle_config || {};
    const _typeKey = _isMtr
        ? (_cfg.motortype || motorTypeFromCategory(_catNm) || 'motor')
        : (_cfg.bodytype || bodyTypeFromCategory(_catNm) || 'mobil');
    const _kind = _isMtr ? 'motor' : 'mobil';
    const _pickDia = (v: string) => diagramSettings[`diagram_${_typeKey}_${v}`] || diagramSettings[`diagram_${_kind}_${v}`] || "";
    const diagramCustom = _pickDia(bodyView) || _pickDia('atas') || diagramSettings[`diagram_${_kind}`] || "";

    if (isLoading) return <div className="h-screen flex items-center justify-center"><Loader2 className="animate-spin text-blue-600" size={48} /></div>;
    if (!booking)  return <div>Data tidak ditemukan</div>;

    // Server menolak memulai inspeksi (jadwal terlewat, belum dibayar, dll.):
    // tampilkan alasannya saja, jangan tampilkan formulir.
    if (startError) return (
        <InspectorLayout>
            <div className="max-w-xl mx-auto mt-16">
                <Card className="border-red-100">
                    <CardContent className="p-8 text-center space-y-4">
                        <div className="mx-auto w-14 h-14 rounded-full bg-red-50 flex items-center justify-center">
                            <AlertTriangle className="text-red-600" size={28} />
                        </div>
                        <h1 className="text-xl font-black text-slate-900">Inspeksi tidak dapat dimulai</h1>
                        <p className="text-sm text-slate-600">{startError}</p>
                        <p className="text-xs font-bold text-slate-400">ORDER #{booking.booking_number}</p>
                        <Button onClick={() => navigate("/inspector/bookings")} className="mt-2">
                            <ChevronLeft size={16} className="mr-1" /> Kembali ke Daftar Booking
                        </Button>
                    </CardContent>
                </Card>
            </div>
        </InspectorLayout>
    );

    const extProg = getTabProgress('exterior');
    const intProg = getTabProgress('interior');
    const engProg = getTabProgress('engine');
    const kakiProg = getTabProgress('kakikaki');

    const tabDefs = [
        { id: "info",     label: "Info Kendaraan", badge: null },
        { id: "exterior", label: "Eksterior",       badge: `${extProg.done}/${extProg.total}` },
        { id: "interior", label: booking?.vehicle_type === 'motor' ? "Instrumen & Kemudi" : "Interior", badge: `${intProg.done}/${intProg.total}` },
        { id: "engine",   label: "Mesin",           badge: `${engProg.done}/${engProg.total}` },
        { id: "kakikaki", label: "Kaki-kaki",       badge: `${kakiProg.done}/${kakiProg.total}` },
        { id: "body",     label: "Diagram Bodi",     badge: null },
        { id: "eval",     label: "Penilaian Akhir",  badge: null },
    ];

    const renderChecklist = (type: 'exterior' | 'interior' | 'engine' | 'kakikaki') => {
        const showError = touchedTabs.has(type);
        return (
            <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {inspectionData[type].map((item: any) => (
                        <InspectionItem
                            key={item.id}
                            label={item.label}
                            value={item.status}
                            onValueChange={(v: string) => updateList(type, item.id, 'status', v)}
                            note={item.note}
                            onNoteChange={(v: string) => updateList(type, item.id, 'note', v)}
                            images={item.images}
                            onUpload={(files: File[]) => handleUploadFiles(type, item.id, files)}
                            uploading={uploadingCount[`${type}-${item.id}`] || 0}
                            onRemoveImage={(idx: number) => handleRemoveImage(type, item.id, idx)}
                            onCaptionChange={(idx: number, cap: string) => updateImageCaption(type, item.id, idx, cap)}
                            showError={showError}
                            onRemove={() => removeItem(type, item.id)}
                            allowVideo={/suara mesin/i.test(item.label)}
                            video={item.video}
                            onVideoUpload={(file: File) => handleUploadVideo(type, item.id, file)}
                            onRemoveVideo={() => handleRemoveVideo(type, item.id)}
                        />
                    ))}
                </div>
                <button
                    type="button"
                    onClick={() => addCustomItem(type)}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 py-3 text-sm font-bold text-slate-500 hover:border-blue-300 hover:text-blue-600 transition-colors"
                >
                    <Plus size={16} /> Tambah Item Pemeriksaan
                </button>
            </div>
        );
    };

    return (
        <InspectorLayout>
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8">
                <div>
                    <div className="flex items-center gap-2 mb-2">
                        <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                            ORDER #{booking.booking_number}
                        </span>
                        <span className="text-[10px] font-black text-red-600 bg-red-50 px-2 py-0.5 rounded uppercase tracking-widest border border-red-100">
                            {(inspectionData.brand || booking.brand_name) ? `${inspectionData.brand || booking.brand_name} ${inspectionData.model || booking.model_name || ''}` : (booking.category_name || 'Kendaraan')}
                        </span>
                        {(booking.contact_phone || booking.customer_phone) && (
                            <a
                                href={`https://wa.me/${waNumber(booking.contact_phone || booking.customer_phone)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-black text-green-700 bg-green-50 px-2 py-0.5 rounded border border-green-200 hover:bg-green-100"
                                title="Hubungi via WhatsApp"
                            >
                                📱 WA: {booking.contact_phone || booking.customer_phone}
                            </a>
                        )}
                    </div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Formulir Inspeksi</h1>
                    <div className="flex items-center gap-3 mt-1">
                        <p className="text-sm text-slate-400 font-medium">Setiap item wajib disertai foto & catatan</p>
                        <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${isOnline ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                            {isOnline ? 'Online' : 'Offline — draf tersimpan lokal'}
                        </span>
                        {draftSavedAt && (
                            <span className="text-[11px] text-slate-400">
                                Draf otomatis tersimpan {draftSavedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        )}
                    </div>
                </div>
                {isLocked ? (
                    <Button variant="outline" className="rounded-xl border-slate-200" onClick={() => navigate("/inspector/bookings")}>
                        <ChevronLeft size={16} className="mr-1" /> Kembali ke Daftar Booking
                    </Button>
                ) : (
                <div className="flex gap-3">
                    <Button variant="outline" className="rounded-xl border-slate-200" onClick={handleSaveDraft} disabled={isSaving}>
                        {isSaving ? <Loader2 className="animate-spin mr-2" size={16} /> : null}
                        Simpan Draf
                    </Button>
                    <Button className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 rounded-xl px-10 shadow-lg shadow-blue-100" onClick={handleFinish} disabled={isSaving}>
                        {isSaving ? <Loader2 className="animate-spin mr-2" size={16} /> : null}
                        Selesaikan Inspeksi
                    </Button>
                </div>
                )}
            </div>

            {isLocked && (
                <div className={cn(
                    "mb-6 rounded-2xl border px-5 py-4 text-sm font-medium",
                    inspectionStatus === 'completed'
                        ? "bg-green-50 border-green-200 text-green-800"
                        : "bg-amber-50 border-amber-200 text-amber-800"
                )}>
                    {inspectionStatus === 'completed'
                        ? "Laporan ini sudah diverifikasi admin dan dikirim ke customer. Formulir ditampilkan dalam mode lihat saja."
                        : "Laporan sudah dikirim dan sedang diverifikasi admin. Formulir dikunci; bila ada yang perlu diperbaiki, admin akan mengembalikannya untuk revisi."}
                </div>
            )}

            {/* Batas 24 jam pengiriman laporan: hitung mundur / peringatan terlambat */}
            <BannerBatasInspeksi inspectionId={inspectionId} terkunci={isLocked} />

            {/* Main card — background inspeksi kuning (#4) */}
            <div ref={kartuFormRef} className="bg-amber-50 rounded-3xl shadow-xl shadow-amber-200/40 ring-1 ring-amber-200/60 overflow-hidden min-h-[70vh] flex flex-col">
                <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col flex-1">
                    {/* Tab bar */}
                    {/* Hanya boleh geser ke samping (layar sempit). Tinggi TabsList bawaan
                        (h-8) ditimpa agar tombol tab setinggi 40px tidak meluber dan
                        memunculkan scrollbar vertikal. */}
                    <div className="border-b border-amber-200/70 overflow-x-auto overflow-y-hidden bg-amber-100/40">
                        <TabsList className="bg-transparent h-16 group-data-horizontal/tabs:h-16 px-4 gap-2">
                            {tabDefs.map((t) => {
                                const isTouched = touchedTabs.has(t.id);
                                const isChecklist = ['exterior', 'interior', 'engine', 'kakikaki'].includes(t.id);
                                const prog = isChecklist ? getTabProgress(t.id as any) : null;
                                const allDone = prog ? prog.done === prog.total : true;

                                return (
                                    <TabsTrigger
                                        key={t.id}
                                        value={t.id}
                                        className="h-10 px-5 rounded-full data-[state=active]:bg-blue-600 data-[state=active]:text-white font-bold transition-all relative"
                                    >
                                        {t.label}
                                        {t.badge && (
                                            <span className={cn(
                                                "ml-2 text-[10px] font-black px-1.5 py-0.5 rounded-full",
                                                allDone
                                                    ? "bg-green-100 text-green-700"
                                                    : isTouched
                                                        ? "bg-red-100 text-red-600"
                                                        : "bg-slate-200 text-slate-500"
                                            )}>
                                                {t.badge}
                                            </span>
                                        )}
                                    </TabsTrigger>
                                );
                            })}
                        </TabsList>
                    </div>

                    <div className="flex-1 overflow-y-auto">
                        {/* Mode lihat saja: semua input & tombol di dalam form dinonaktifkan */}
                        <fieldset disabled={isLocked} className="contents">
                        {/* Info */}
                        <TabsContent value="info" className="p-8 m-0 space-y-8 animate-in fade-in slide-in-from-bottom-4">
                            {catMismatch && (
                                <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4 flex items-start gap-2">
                                    <AlertTriangle size={18} className="text-red-600 mt-0.5" />
                                    <div className="text-sm">
                                        <p className="font-black text-red-700">Kategori tidak sesuai paket</p>
                                        <p className="text-red-600">
                                            Customer memesan paket <b>{booking?.category_name || catName(bookedCatId)}</b>, tetapi model yang dipilih
                                            termasuk kategori <b>{catName(modelCatId)}</b>. Konfirmasi ke customer / tandai perlu penyesuaian harga.
                                        </p>
                                    </div>
                                </div>
                            )}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                {/* Identitas kendaraan dari MASTER (dipilih inspektor) */}
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Merek</Label>
                                    <Select
                                        value={inspectionData.car_brand_id}
                                        onValueChange={(v) => {
                                            const b = brandList.find((x: any) => String(x.id) === String(v));
                                            setInspectionData((p: any) => ({ ...p, car_brand_id: v, brand: b?.name || "", car_model_id: "", model: "", car_variant_id: "" }));
                                        }}
                                    >
                                        <SelectTrigger className="w-full py-6 rounded-xl font-bold">
                                            <span className={inspectionData.brand ? "" : "text-slate-400 font-normal"}>{inspectionData.brand || "Pilih merek"}</span>
                                        </SelectTrigger>
                                        <SelectContent>
                                            {brandList.map((b: any) => (<SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Model{(() => { const cn = booking?.category_name || catName(bookedCatId); return cn ? <span className="ml-1 text-blue-600 normal-case tracking-normal">(paket: {cn})</span> : null; })()}</Label>
                                    <Select
                                        value={inspectionData.car_model_id}
                                        disabled={!inspectionData.car_brand_id}
                                        onValueChange={(v) => {
                                            const m = modelList.find((x: any) => String(x.id) === String(v));
                                            setInspectionData((p: any) => ({ ...p, car_model_id: v, model: m?.name || "", car_variant_id: "" }));
                                        }}
                                    >
                                        <SelectTrigger className="w-full py-6 rounded-xl font-bold">
                                            <span className={inspectionData.model ? "" : "text-slate-400 font-normal"}>{inspectionData.model || "Pilih model"}</span>
                                        </SelectTrigger>
                                        <SelectContent>
                                            {filteredModels.length > 0
                                                ? filteredModels.map((m: any) => (<SelectItem key={m.id} value={String(m.id)}>{m.name}</SelectItem>))
                                                : <div className="px-3 py-2 text-xs text-slate-400">Tidak ada model untuk paket ini pada merek tsb.</div>}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Tipe/Varian</Label>
                                    <Input
                                        type="text"
                                        value={inspectionData.variant}
                                        onChange={(e) => setInspectionData((p: any) => ({ ...p, variant: e.target.value, car_variant_id: "" }))}
                                        placeholder="Ketik tipe/varian (mis. 1.5 G CVT, Turbo, Sport)"
                                        className="w-full py-6 rounded-xl font-bold placeholder:font-normal placeholder:normal-case placeholder:text-slate-400"
                                    />
                                </div>
                                {[
                                    { label: "Tahun",         key: "year",           placeholder: "mis. 2019",    type: "number", cls: "font-bold" },
                                    { label: "Warna (sesuai STNK)", key: "exterior_color", placeholder: "mis. Hitam Metalik", type: "text",  cls: "font-bold" },
                                    { label: "Plat Nomor",   key: "plate_number",   placeholder: "mis. L 1234 AB", type: "text",   cls: "uppercase font-bold" },
                                    { label: "Nomor Mesin",   key: "engine_number",  placeholder: "mis. NR123...", type: "text",   cls: "font-mono uppercase" },
                                    { label: "Pajak Berlaku", key: "tax_valid_until", placeholder: "",           type: "date",   cls: "font-bold" },
                                ].map(f => (
                                    <div key={f.key} className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">{f.label}</Label>
                                        {f.type === "date" ? (
                                            <InputTanggal
                                                value={String(inspectionData[f.key] || "").slice(0, 10)}
                                                onChange={(v) => setInspectionData((p: any) => ({ ...p, [f.key]: v }))}
                                                disabled={isLocked}
                                                className={`py-6 rounded-xl ${f.cls}`}
                                            />
                                        ) : (
                                        <Input
                                            type={f.type}
                                            value={inspectionData[f.key]}
                                            onChange={(e) => setInspectionData({ ...inspectionData, [f.key]: e.target.value })}
                                            placeholder={f.placeholder}
                                            className={`py-6 rounded-xl ${f.cls} placeholder:font-normal placeholder:normal-case placeholder:text-slate-400`}
                                        />
                                        )}
                                    </div>
                                ))}
                                {/* Odometer: pemisah ribuan + toggle KM/Miles */}
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Odometer</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            type="text"
                                            inputMode="numeric"
                                            value={inspectionData.odometer !== "" && inspectionData.odometer !== null && inspectionData.odometer !== undefined
                                                ? Number(String(inspectionData.odometer).replace(/\D/g, "") || 0).toLocaleString("id-ID")
                                                : ""}
                                            onChange={(e) => {
                                                const raw = e.target.value.replace(/\D/g, "");
                                                setInspectionData({ ...inspectionData, odometer: raw });
                                            }}
                                            placeholder="mis. 45.000"
                                            className="py-6 rounded-xl font-bold flex-1 placeholder:font-normal placeholder:normal-case placeholder:text-slate-400"
                                        />
                                        <div className="flex rounded-xl border border-slate-200 overflow-hidden shrink-0">
                                            {(["km", "mi"] as const).map((u) => (
                                                <button
                                                    key={u}
                                                    type="button"
                                                    onClick={() => setInspectionData({ ...inspectionData, odometer_unit: u })}
                                                    className={`px-4 text-sm font-black transition-colors ${(inspectionData.odometer_unit || "km") === u ? "bg-blue-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"}`}
                                                >
                                                    {u === "km" ? "KM" : "Miles"}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    {inspectionData.odometer !== "" && inspectionData.odometer != null && (
                                        <p className="text-[11px] text-slate-400">
                                            ≈ {(inspectionData.odometer_unit || "km") === "km"
                                                ? `${Math.round(Number(String(inspectionData.odometer).replace(/\D/g,"")||0) * 0.621371).toLocaleString("id-ID")} mi`
                                                : `${Math.round(Number(String(inspectionData.odometer).replace(/\D/g,"")||0) / 0.621371).toLocaleString("id-ID")} km`}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Konfigurasi Kendaraan -> checklist menyesuaikan tiap unit */}
                            <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-5">
                                <div className="flex items-center gap-2 mb-1">
                                    <Wrench size={16} className="text-blue-600" />
                                    <h4 className="font-bold text-slate-800">Konfigurasi Kendaraan</h4>
                                    {!isMotor && (inspectionData.vehicle_config as any)?.bodytype && (
                                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-200 uppercase tracking-widest">
                                            Standar Bodi: {BODYTYPE_LABEL[(inspectionData.vehicle_config as any).bodytype] || '-'}
                                        </span>
                                    )}
                                    {isMotor && (inspectionData.vehicle_config as any)?.motortype && (
                                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-200 uppercase tracking-widest">
                                            Standar Motor: {MOTORTYPE_LABEL[(inspectionData.vehicle_config as any).motortype] || '-'}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-500 mb-4">
                                    Sesuaikan komponen unit ini — checklist akan menyesuaikan otomatis (mis. sasis, transmisi, power steering, dll).
                                </p>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    {(isMotor ? CONFIG_FIELDS.motor : CONFIG_FIELDS.mobil)
                                        .map(f => (
                                        <div key={f.key} className="space-y-2">
                                            <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">{f.label}</Label>
                                            <Select value={(inspectionData.vehicle_config as any)?.[f.key] || ''} onValueChange={(v) => updateConfig(f.key, v)}>
                                                <SelectTrigger className="w-full py-5 rounded-xl font-semibold">
                                                    <SelectValue placeholder="Pilih">
                                                        {f.options.find(([val]) => val === ((inspectionData.vehicle_config as any)?.[f.key] || ''))?.[1] || 'Pilih'}
                                                    </SelectValue>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {f.options.map(([val, lbl]) => (
                                                        <SelectItem key={val} value={val}>{lbl}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Fitur 2: VIN Verification */}
                            <div className="border-t border-slate-100 pt-6">
                                <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Nomor Rangka / VIN (17 Karakter)</Label>
                                <Input
                                    value={vin}
                                    onChange={(e) => setVin(e.target.value.toUpperCase())}
                                    maxLength={17}
                                    placeholder="mis. MHFAB1234567890XY"
                                    className="py-6 rounded-xl font-mono uppercase tracking-wider mt-2 placeholder:font-normal placeholder:normal-case placeholder:text-slate-400"
                                />
                                <div className="flex items-center justify-between mt-2 text-sm">
                                    {validateVinClient(vin) ? (
                                        <span className="text-red-600 font-medium">{validateVinClient(vin)}</span>
                                    ) : vin.trim().length === 17 ? (
                                        <span className="text-emerald-600 font-medium">VIN valid ✓</span>
                                    ) : (
                                        <span className="text-slate-400">{vin.trim().length}/17 karakter — tanpa huruf I, O, Q</span>
                                    )}
                                    {decodeWmiClient(vin) && (
                                        <span className="font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                                            {decodeWmiClient(vin)}
                                        </span>
                                    )}
                                </div>
                                {vinHistory && vinHistory.count > 0 && (
                                    <div className="mt-3 rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
                                        <p className="text-sm font-black text-amber-700">⚠️ Kendaraan ini sudah pernah diinspeksi {vinHistory.count}×</p>
                                        <p className="text-xs text-amber-600 mt-0.5">
                                            Terakhir: {formatTanggal(vinHistory.items[0].created_at)}
                                            {vinHistory.items[0].overall_score ? ` · Skor ${vinHistory.items[0].overall_score}` : ''}
                                            {vinHistory.items[0].brand ? ` · ${vinHistory.items[0].brand} ${vinHistory.items[0].model || ''}` : ''}
                                        </p>
                                    </div>
                                )}
                                {vinHistory && vinHistory.count === 0 && vin.trim().length >= 10 && (
                                    <p className="mt-2 text-xs text-emerald-600 font-medium">✓ Belum ada riwayat inspeksi untuk kendaraan ini.</p>
                                )}
                            </div>

                            {/* Verifikasi Dokumen via Samsat (cek manual oleh inspektor) */}
                            <div className="border-t border-slate-100 pt-6">
                                <div className="flex items-center gap-2 mb-1">
                                    <ShieldAlert size={18} className="text-blue-600" />
                                    <h3 className="font-bold text-slate-800">Verifikasi Dokumen (Samsat)</h3>
                                </div>
                                <p className="text-sm text-slate-500 mb-4">
                                    Cek keaslian plat & surat kendaraan via website Samsat (mis. e-Samsat Jatim), lalu unggah screenshot buktinya.
                                </p>

                                {/* Tombol cek e-Samsat otomatis sesuai kode plat */}
                                {(() => {
                                    const samsat = getSamsatInfo(inspectionData.plate_number);
                                    return (
                                        <div className="mb-5 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                                            <div className="flex-1">
                                                <p className="text-xs font-bold text-slate-700">
                                                    {inspectionData.plate_number
                                                        ? <>Plat <span className="font-black">{inspectionData.plate_number}</span> terdeteksi: <span className="text-blue-700">{samsat.region}</span></>
                                                        : "Isi Plat Nomor dulu untuk membuka e-Samsat yang sesuai."}
                                                </p>
                                                {!samsat.detected && inspectionData.plate_number && (
                                                    <p className="text-[11px] text-slate-500 mt-0.5">Wilayah tidak dikenali otomatis — link membuka daftar provinsi, pilih manual.</p>
                                                )}
                                            </div>
                                            <a
                                                href={samsat.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-blue-700"
                                            >
                                                <Search size={16} /> Cek di Samsat <ExternalLink size={14} />
                                            </a>
                                        </div>
                                    );
                                })()}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Status Verifikasi</Label>
                                        <Select value={samsatStatus} onValueChange={setSamsatStatus}>
                                            <SelectTrigger className="w-full py-6 rounded-xl font-bold">
                                                <SelectValue placeholder="Pilih status verifikasi">
                                                    {({ valid: 'Valid (Dokumen Asli)', tidak_valid: 'Tidak Valid / Bodong' } as Record<string, string>)[samsatStatus] || 'Pilih status verifikasi'}
                                                </SelectValue>
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="valid">Valid (Dokumen Asli)</SelectItem>
                                                <SelectItem value="tidak_valid">Tidak Valid / Bodong</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Screenshot Bukti Samsat</Label>
                                        {samsatScreenshot ? (
                                            <div className="relative group">
                                                <img src={getFileUrl(samsatScreenshot)} alt="Bukti Samsat" className="w-full h-32 object-cover rounded-2xl border border-slate-200" />
                                                <button
                                                    onClick={() => setSamsatScreenshot("")}
                                                    className="absolute top-2 right-2 bg-white/90 rounded-full p-1.5 shadow hover:bg-red-50"
                                                >
                                                    <X size={14} className="text-red-500" />
                                                </button>
                                            </div>
                                        ) : (
                                            <label className="flex flex-col items-center justify-center h-32 rounded-2xl border-2 border-dashed border-slate-200 cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition-all">
                                                {uploadingSamsat ? (
                                                    <Loader2 size={20} className="animate-spin text-blue-500" />
                                                ) : (
                                                    <>
                                                        <Camera size={20} className="text-slate-400 mb-1" />
                                                        <span className="text-xs font-bold text-slate-400">Unggah Screenshot</span>
                                                    </>
                                                )}
                                                <input type="file" accept="image/*" className="hidden"
                                                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUploadSamsat(f); }} />
                                            </label>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="border-t border-slate-100 pt-6">
                                <div className="flex items-center gap-2 mb-1">
                                    <Camera size={18} className="text-blue-600" />
                                    <h3 className="font-bold text-slate-800">Foto Keseluruhan Kendaraan</h3>
                                    <span className="text-[10px] font-bold text-red-500 bg-red-50 px-2 py-0.5 rounded-full">WAJIB</span>
                                </div>
                                <p className="text-sm text-slate-400 mb-4">Unggah foto 4 sisi (wajib) + 2 foto perspektif/serong (opsional) untuk memperjelas penyok.</p>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    {([
                                        ['front', 'Tampak Depan'],
                                        ['rear',  'Tampak Belakang'],
                                        ['left',  'Tampak Kiri'],
                                        ['right', 'Tampak Kanan'],
                                        ['perspective_fl', 'Perspektif Depan-Kiri'],
                                        ['perspective_br', 'Perspektif Belakang-Kanan'],
                                    ] as [keyof typeof exteriorPhotos, string][]).map(([side, label]) => (
                                        <div key={side}>
                                            <p className="text-xs font-bold text-slate-500 mb-2">{label}{(side === 'perspective_fl' || side === 'perspective_br') ? ' (opsional)' : ''}</p>
                                            {exteriorPhotos[side] ? (
                                                <div className="relative group">
                                                    <img src={getFileUrl(exteriorPhotos[side])} alt={label} className="w-full h-32 object-cover rounded-2xl border border-slate-200" />
                                                    <button
                                                        type="button"
                                                        onClick={() => setExteriorPhotos(prev => ({ ...prev, [side]: "" }))}
                                                        className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 rounded-2xl cursor-pointer hover:border-blue-400 hover:bg-blue-50/40 transition-all">
                                                    {uploadingSide === side ? (
                                                        <Loader2 className="animate-spin text-blue-500" size={22} />
                                                    ) : (
                                                        <>
                                                            <Upload size={20} className="text-slate-400 mb-1" />
                                                            <span className="text-[11px] text-slate-400">Pilih foto</span>
                                                        </>
                                                    )}
                                                    <input
                                                        type="file"
                                                        accept="image/*"
                                                        className="hidden"
                                                        onChange={(e) => e.target.files?.[0] && handleUploadExterior(side, e.target.files[0])}
                                                    />
                                                </label>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </TabsContent>
                        <TabsContent value="exterior" className="p-8 m-0 space-y-4 animate-in fade-in slide-in-from-bottom-4">
                            {touchedTabs.has('exterior') && extProg.done < extProg.total && (
                                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-sm font-medium">
                                    <AlertTriangle size={16} />
                                    {extProg.total - extProg.done} item belum lengkap (perlu foto & catatan)
                                </div>
                            )}
                            {renderChecklist('exterior')}
                        </TabsContent>

                        <TabsContent value="interior" className="p-8 m-0 space-y-4 animate-in fade-in slide-in-from-bottom-4">
                            {touchedTabs.has('interior') && intProg.done < intProg.total && (
                                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-sm font-medium">
                                    <AlertTriangle size={16} />
                                    {intProg.total - intProg.done} item belum lengkap (perlu foto & catatan)
                                </div>
                            )}
                            {renderChecklist('interior')}
                        </TabsContent>

                        <TabsContent value="engine" className="p-8 m-0 space-y-4 animate-in fade-in slide-in-from-bottom-4">
                            {touchedTabs.has('engine') && engProg.done < engProg.total && (
                                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-sm font-medium">
                                    <AlertTriangle size={16} />
                                    {engProg.total - engProg.done} item belum lengkap (perlu foto & catatan)
                                </div>
                            )}
                            {renderChecklist('engine')}
                        </TabsContent>

                        <TabsContent value="kakikaki" className="p-8 m-0 space-y-4 animate-in fade-in slide-in-from-bottom-4">
                            {touchedTabs.has('kakikaki') && kakiProg.done < kakiProg.total && (
                                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-sm font-medium">
                                    <AlertTriangle size={16} />
                                    {kakiProg.total - kakiProg.done} item belum lengkap (perlu foto & catatan)
                                </div>
                            )}
                            {renderChecklist('kakikaki')}
                        </TabsContent>

                        {/* Body diagram */}
                        <TabsContent value="body" className="p-8 m-0 space-y-8 animate-in fade-in slide-in-from-bottom-4">
                            {/* #27 Pilih tampak diagram: atas/depan/belakang/kiri/kanan */}
                            <div className="flex flex-wrap gap-2">
                                {([['atas', 'Atas'], ['depan', 'Depan'], ['belakang', 'Belakang'], ['kiri', 'Kiri'], ['kanan', 'Kanan']] as const).map(([key, label]) => {
                                    const count = damagePoints.filter(p => (p.view || 'atas') === key).length;
                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => setBodyView(key)}
                                            className={`px-4 py-2 rounded-full text-sm font-bold transition-all ${bodyView === key ? 'bg-blue-600 text-white shadow' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}
                                        >
                                            Tampak {label}{count > 0 ? ` (${count})` : ''}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex flex-col lg:flex-row gap-8 items-start">
                                <div className="flex-1 bg-slate-100 rounded-3xl p-8 flex items-center justify-center relative overflow-hidden">
                                    <div className="text-[10px] absolute top-4 left-6 font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                        <Info size={14} /> Klik area pada diagram untuk menandai titik
                                    </div>
                                    {diagramCustom ? (
                                        <svg ref={svgRef} viewBox="0 0 400 200" className="w-full max-w-lg cursor-crosshair overflow-visible" onClick={handleSvgClick}>
                                            <image href={getFileUrl(diagramCustom)} x="0" y="0" width="400" height="200" preserveAspectRatio="xMidYMid meet" />
                                            {damagePoints.filter(p => (p.view || 'atas') === bodyView).map(p => (
                                                <circle key={p.id} cx={p.x * 4} cy={p.y * 2} r="6" fill={STATUS_HEX[p.status] || "#ef4444"} stroke="white" strokeWidth="1.5" />
                                            ))}
                                        </svg>
                                    ) : booking?.vehicle_type === 'motor' ? (
                                        <svg ref={svgRef} viewBox="0 0 400 200" className="w-full max-w-lg cursor-crosshair overflow-visible" onClick={handleSvgClick}>
                                            <circle cx="100" cy="130" r="28" fill="white" stroke="#94a3b8" strokeWidth="3" />
                                            <circle cx="100" cy="130" r="10" fill="none" stroke="#94a3b8" strokeWidth="2" />
                                            <circle cx="300" cy="130" r="28" fill="white" stroke="#94a3b8" strokeWidth="3" />
                                            <circle cx="300" cy="130" r="10" fill="none" stroke="#94a3b8" strokeWidth="2" />
                                            <path d="M100,130 L140,80 L280,80 L300,130 M140,80 L180,120 L270,120 L280,80 L240,50 L160,50 Z" fill="none" stroke="#94a3b8" strokeWidth="3" />
                                            <path d="M170,50 Q210,42 250,50 L260,65 L160,65 Z" fill="white" stroke="#94a3b8" strokeWidth="2" />
                                            <path d="M140,80 L130,40 L110,40 M130,40 L150,38" fill="none" stroke="#94a3b8" strokeWidth="3" />
                                            <path d="M220,125 L320,115" fill="none" stroke="#94a3b8" strokeWidth="3" />
                                            <path d="M140,80 C150,55 180,45 200,50 L195,80 Z" fill="white" stroke="#94a3b8" strokeWidth="2" />
                                            {damagePoints.filter(p => (p.view || 'atas') === bodyView).map(p => (
                                                <circle key={p.id} cx={p.x * 4} cy={p.y * 2} r="6" fill={STATUS_HEX[p.status] || "#ef4444"} stroke="white" strokeWidth="1.5" />
                                            ))}
                                        </svg>
                                    ) : (
                                        <svg ref={svgRef} viewBox="0 0 400 200" className="w-full max-w-lg cursor-crosshair overflow-visible" onClick={handleSvgClick}>
                                            <path d="M50,100 Q50,40 100,30 L300,30 Q350,40 350,100 Q350,160 300,170 L100,170 Q50,160 50,100" fill="white" stroke="#94a3b8" strokeWidth="2" />
                                            <rect x="90" y="45" width="220" height="110" rx="20" fill="none" stroke="#e2e8f0" strokeWidth="2" />
                                            <line x1="120" y1="30" x2="120" y2="170" stroke="#e2e8f0" strokeWidth="2" />
                                            <line x1="280" y1="30" x2="280" y2="170" stroke="#e2e8f0" strokeWidth="2" />
                                            <rect x="60" y="60" width="30" height="20" rx="5" fill="#f8fafc" stroke="#e2e8f0" />
                                            <rect x="60" y="120" width="30" height="20" rx="5" fill="#f8fafc" stroke="#e2e8f0" />
                                            <rect x="310" y="60" width="30" height="20" rx="5" fill="#f8fafc" stroke="#e2e8f0" />
                                            <rect x="310" y="120" width="30" height="20" rx="5" fill="#f8fafc" stroke="#e2e8f0" />
                                            {damagePoints.filter(p => (p.view || 'atas') === bodyView).map(p => (
                                                <circle key={p.id} cx={p.x * 4} cy={p.y * 2} r="6" fill={STATUS_HEX[p.status] || "#ef4444"} stroke="white" strokeWidth="1.5" />
                                            ))}
                                        </svg>
                                    )}
                                </div>

                                <div className="w-full lg:w-96 space-y-6">
                                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                        <ShieldAlert size={18} className="text-blue-500" />
                                        Titik Kondisi Body — Tampak {bodyView.charAt(0).toUpperCase() + bodyView.slice(1)} ({damagePoints.filter(p => (p.view || 'atas') === bodyView).length})
                                    </h3>
                                    <ScrollArea className="h-96 pr-4">
                                        <div className="space-y-4">
                                            {damagePoints.filter(p => (p.view || 'atas') === bodyView).length > 0 ? damagePoints.map((point, i) => {
                                                if ((point.view || 'atas') !== bodyView) return null;
                                                const opt = PANEL_STATUS_OPTIONS.find(o => o.value === point.status) || PANEL_STATUS_OPTIONS[1];
                                                return (
                                                <div key={point.id} className="p-4 bg-white rounded-2xl border shadow-sm space-y-2">
                                                    <div className="flex justify-between items-center">
                                                        <span className="text-[10px] font-black text-slate-600 bg-slate-100 px-2 py-0.5 rounded">TITIK #{i + 1}</span>
                                                        <Button variant="ghost" size="icon" className="h-6 w-6 text-slate-400" onClick={() => setDamagePoints(damagePoints.filter(p => p.id !== point.id))}>
                                                            <X size={14} />
                                                        </Button>
                                                    </div>
                                                    <Select
                                                        value={point.status}
                                                        onValueChange={(v) => {
                                                            const n = [...damagePoints];
                                                            n[i] = { ...n[i], status: v };
                                                            setDamagePoints(n);
                                                        }}
                                                    >
                                                        <SelectTrigger className={`h-8 rounded-lg font-bold text-xs border ${opt.color}`}>
                                                            <SelectValue>{opt.label}</SelectValue>
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {PANEL_STATUS_OPTIONS.map(o => (
                                                                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <Input
                                                        value={point.note}
                                                        placeholder="Catatan (opsional)"
                                                        onChange={(e) => {
                                                            const n = [...damagePoints];
                                                            n[i].note = e.target.value;
                                                            setDamagePoints(n);
                                                        }}
                                                        className="border-none bg-slate-50 h-8 text-xs font-medium"
                                                    />
                                                </div>
                                                );
                                            }) : (
                                                <div className="text-center py-12 text-slate-400">
                                                    <AlertCircle size={32} className="mx-auto mb-2 opacity-20" />
                                                    <p className="text-xs font-bold uppercase tracking-widest">Belum ada titik ditandai</p>
                                                </div>
                                            )}
                                        </div>
                                    </ScrollArea>
                                </div>
                            </div>
                        </TabsContent>
                        <TabsContent value="eval" className="p-8 m-0 space-y-10 animate-in fade-in slide-in-from-bottom-4">
                            {(() => {
                                const fails = criticalFailures(inspectionData.exterior, inspectionData.interior, inspectionData.engine, inspectionData.kakikaki);
                                if (fails.length === 0) return null;
                                return (
                                    <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-5">
                                        <div className="flex items-center gap-2 text-red-700 font-black">
                                            <AlertTriangle size={18} /> Peringatan: Komponen Kritis Bermasalah
                                        </div>
                                        <p className="text-sm text-red-600 mt-1">
                                            Item keselamatan/struktural berikut berstatus kurang/rusak, sehingga Skor Keseluruhan dibatasi otomatis:
                                        </p>
                                        <ul className="mt-2 flex flex-wrap gap-2">
                                            {fails.map((f, i) => (
                                                <li key={i} className="text-xs font-bold bg-white text-red-700 ring-1 ring-red-200 px-3 py-1 rounded-full">
                                                    {f.label} — {f.status === 'rusak' ? 'Rusak' : 'Kurang'}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                );
                            })()}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                                {[
                                    { label: isMotor ? 'Bodi & Rangka' : 'Eksterior', key: 'exterior' },
                                    { label: isMotor ? 'Instrumen & Kemudi' : 'Interior',  key: 'interior' },
                                    { label: isMotor ? 'Mesin & Penggerak' : 'Mesin',     key: 'engine' },
                                    { label: isMotor ? 'Kaki-kaki & Suspensi' : 'Kaki-kaki', key: 'kakikaki' },
                                ].map((cat) => {
                                    const grade = inspectionData.assessment.scores[cat.key as keyof typeof inspectionData.assessment.scores];
                                    return (
                                        <div key={cat.key} className="p-5 rounded-2xl bg-white border shadow-sm">
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Skor {cat.label}</p>
                                            <Select
                                                value={grade}
                                                onValueChange={(v) => setInspectionData((prev: any) => ({
                                                    ...prev,
                                                    assessment: { ...prev.assessment, scores: { ...prev.assessment.scores, [cat.key]: v } }
                                                }))}
                                            >
                                                <SelectTrigger className={`py-7 rounded-xl bg-slate-50 border-none text-2xl font-black ${GRADE_COLOR[grade] || 'text-slate-700'}`}>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {(['A', 'B', 'C', 'D', 'E'] as const).map((g) => (
                                                        <SelectItem key={g} value={g}>
                                                            <span className={GRADE_COLOR[g]}>Grade {g}</span> — {GRADE_LABEL[g]}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    );
                                })}
                                {/* Skor Keseluruhan: otomatis (rata-rata 4 kategori) */}
                                <div className="p-5 rounded-2xl bg-blue-50/50 border border-blue-100 shadow-sm">
                                    <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-3 flex items-center gap-1">
                                        <Sparkles size={12} /> Keseluruhan
                                    </p>
                                    <div className="py-[14px] text-center bg-white rounded-xl border border-blue-100">
                                        <span className={`text-3xl font-black ${GRADE_COLOR[inspectionData.assessment.scores.overall] || 'text-slate-700'}`}>
                                            {inspectionData.assessment.scores.overall}
                                        </span>
                                        <span className="block text-[10px] font-bold text-slate-500 mt-1">{GRADE_LABEL[inspectionData.assessment.scores.overall]}</span>
                                    </div>
                                    <p className="text-[9px] text-slate-400 mt-2 text-center">Rata-rata 4 kategori (otomatis)</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest px-2">Catatan Final</Label>
                                    <Textarea
                                        placeholder="Rangkuman kondisi menyeluruh..."
                                        className="rounded-2xl min-h-[120px] bg-white border-slate-200"
                                        value={inspectionData.assessment.finalNotes}
                                        onChange={(e) => setInspectionData({ ...inspectionData, assessment: { ...inspectionData.assessment, finalNotes: e.target.value } })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest px-2">Rekomendasi Perbaikan</Label>
                                    <Textarea
                                        placeholder="Apa saja yang perlu segera diperbaiki?"
                                        className="rounded-2xl min-h-[120px] bg-white border-slate-200"
                                        value={inspectionData.assessment.recommendation}
                                        onChange={(e) => setInspectionData({ ...inspectionData, assessment: { ...inspectionData.assessment, recommendation: e.target.value } })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest px-2">Referensi Bengkel</Label>

                                    {/* Ringkasan bidang perbaikan yang dibutuhkan menurut temuan */}
                                    {keahlianDibutuhkan.size > 0 && (
                                        <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3 space-y-1">
                                            <p className="text-[11px] font-black text-amber-700 uppercase tracking-wider">
                                                Temuan membutuhkan perbaikan
                                            </p>
                                            {Array.from(keahlianDibutuhkan.entries()).map(([spes, items]) => (
                                                <p key={spes} className="text-[11px] text-amber-800 leading-snug">
                                                    <span className="font-bold">{spes}</span> — {items.slice(0, 3).join(', ')}
                                                    {items.length > 3 ? `, +${items.length - 3} lainnya` : ''}
                                                </p>
                                            ))}
                                            <p className="text-[11px] text-amber-600 pt-1">
                                                Bengkel yang sesuai ditandai dan ditampilkan lebih dulu di bawah.
                                            </p>
                                        </div>
                                    )}

                                    <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2 max-h-56 overflow-y-auto">
                                        {bengkelTerurut.length === 0 ? (
                                            <p className="text-xs text-slate-400 px-1 py-2">Belum ada data bengkel untuk kota/jenis kendaraan ini.</p>
                                        ) : bengkelTerurut.map((w: any) => {
                                            const checked = recommendedWorkshops.includes(w.id);
                                            return (
                                                <label key={w.id} className="flex items-start gap-3 p-2 rounded-xl hover:bg-slate-50 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={(e) => {
                                                            setRecommendedWorkshops(prev =>
                                                                e.target.checked ? [...prev, w.id] : prev.filter(id => id !== w.id)
                                                            );
                                                        }}
                                                        className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                                    />
                                                    <span className="text-sm">
                                                        <span className="font-semibold text-slate-800">{w.name}</span>
                                                        {w._cocok && (
                                                            <span className="ml-2 inline-block rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-700 align-middle">
                                                                SESUAI TEMUAN
                                                            </span>
                                                        )}
                                                        {w.specialization && <span className="text-[11px] text-blue-600 ml-2">{w.specialization}</span>}
                                                        {w.address && <span className="block text-[11px] text-slate-400">{w.address}</span>}
                                                        {w.phone && <span className="block text-[11px] text-green-600 font-semibold">📞 {w.phone}</span>}
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                    <p className="text-[11px] text-slate-400 px-2">
                                        Daftar disaring menurut kota dan jenis kendaraan. Tanda SESUAI TEMUAN muncul bila
                                        keahlian bengkel cocok dengan kerusakan yang ditemukan. Daftar ini bersifat informasi
                                        bagi customer, bukan jaminan mutu pekerjaan bengkel.
                                    </p>
                                </div>
                            </div>
                            <div className="max-w-md space-y-4">
                                <div className="px-2">
                                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Estimasi Harga Jual (Rupiah)</Label>
                                </div>
                                <RupiahInput
                                    value={inspectionData.assessment.priceEstimate}
                                    onValueChange={(v: number) => setInspectionData({ ...inspectionData, assessment: { ...inspectionData.assessment, priceEstimate: v } })}
                                    className="py-10 text-3xl font-black text-blue-600 bg-blue-50 border-2 border-blue-100 rounded-3xl"
                                />
                                <RekomendasiHarga
                                    data={{
                                        car_model_id: inspectionData.car_model_id,
                                        year: inspectionData.year,
                                        odometer: inspectionData.odometer,
                                        odometer_unit: inspectionData.odometer_unit || "km",
                                        vehicle_type: booking?.vehicle_type,
                                        overall_score: inspectionData.assessment.scores.overall,
                                        tax_valid_until: inspectionData.tax_valid_until,
                                        repair_items: repairItems,
                                    }}
                                    onPakai={(v) => setInspectionData({ ...inspectionData, assessment: { ...inspectionData.assessment, priceEstimate: v } })}
                                />
                                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
                                    <p className="text-[12px] text-amber-700 leading-relaxed">
                                        <b>Cara mengisi:</b> gunakan rekomendasi sistem di atas sebagai acuan, lalu sesuaikan
                                        dengan pengecekan harga pasaran (mis. di OLX atau Mobil123) dan kondisi kendaraan
                                        yang Anda temukan.
                                    </p>
                                </div>
                            </div>

                            {/* Estimasi Biaya Perbaikan */}
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                        <Wrench size={18} className="text-blue-600" /> Estimasi Biaya Perbaikan
                                    </h3>
                                    <Button type="button" variant="outline" size="sm" onClick={addRepairItem} className="gap-1 rounded-xl">
                                        <Plus size={14} /> Tambah Part
                                    </Button>
                                </div>
                                <p className="text-sm text-slate-400 mb-4">Daftar part yang perlu diperbaiki beserta perkiraan biayanya (opsional).</p>

                                {repairItems.length > 0 ? (
                                    <div className="space-y-3">
                                        {repairItems.map((r, idx) => (
                                            <div key={idx} className="flex gap-3 items-center">
                                                <Input
                                                    placeholder="Nama part (mis. Bumper Depan)"
                                                    value={r.part}
                                                    onChange={(e) => updateRepairItem(idx, 'part', e.target.value)}
                                                    className="flex-1 bg-slate-50 border-slate-200 rounded-xl"
                                                />
                                                <div className="relative w-44">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">Rp</span>
                                                    <Input
                                                        type="number"
                                                        placeholder="0"
                                                        value={r.cost}
                                                        onChange={(e) => updateRepairItem(idx, 'cost', e.target.value)}
                                                        className="pl-9 bg-slate-50 border-slate-200 rounded-xl"
                                                    />
                                                </div>
                                                <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-slate-400 shrink-0" onClick={() => removeRepairItem(idx)}>
                                                    <X size={16} />
                                                </Button>
                                            </div>
                                        ))}
                                        <div className="flex justify-between items-center pt-3 border-t border-slate-200 mt-2">
                                            <span className="font-bold text-slate-700">TOTAL ESTIMASI BIAYA</span>
                                            <span className="font-black text-lg text-blue-600">{rupiah(repairTotal)}</span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 text-sm">
                                        Belum ada part. Klik "Tambah Part" bila ada bagian yang perlu perbaikan.
                                    </div>
                                )}
                            </div>
                        </TabsContent>
                        </fieldset>
                    </div>

                    {/* Footer navigation */}
                    <div className="p-6 border-t bg-slate-50/50 flex justify-between items-center px-8">
                        <Button
                            variant="ghost"
                            className="font-bold text-slate-500 hover:text-slate-900 h-12 rounded-xl"
                            onClick={() => {
                                const currIdx = TABS.indexOf(activeTab);
                                if (currIdx > 0) setActiveTab(TABS[currIdx - 1]);
                            }}
                            disabled={activeTab === 'info'}
                        >
                            <ChevronLeft className="mr-2" /> Sebelumnya
                        </Button>

                        {activeTab !== 'eval' ? (
                            <Button
                                className="bg-slate-900 hover:bg-black rounded-xl px-10 h-10 font-bold"
                                onClick={handleNext}
                            >
                                Selanjutnya <ChevronRight className="ml-2" />
                            </Button>
                        ) : isLocked ? (
                            <span />
                        ) : (
                            <Button
                                className="bg-green-600 hover:bg-green-700 rounded-xl px-12 h-12 shadow-xl shadow-green-200 font-black text-lg gap-2"
                                onClick={handleFinish}
                                disabled={isSaving}
                            >
                                {isSaving ? <Loader2 className="animate-spin" size={24} /> : <CheckCircle2 size={24} />}
                                {isSaving ? "MEMPROSES..." : "SELESAIKAN INSPEKSI"}
                            </Button>
                        )}
                    </div>
                </Tabs>
            </div>
            <Dialog open={addItemCat !== null} onOpenChange={(o) => { if (!o) setAddItemCat(null); }}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-black">Tambah Item Pemeriksaan</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-2 py-1">
                        <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Nama Item</Label>
                        <Input
                            autoFocus
                            value={newItemLabel}
                            onChange={(e) => setNewItemLabel(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmAddItem(); } }}
                            placeholder="Mis. Kondisi Karpet Dasar, Sabuk Pengaman, dll."
                            className="rounded-xl py-6"
                        />
                    </div>
                    <DialogFooter className="flex gap-2 sm:gap-2">
                        <Button variant="outline" className="flex-1 rounded-xl" onClick={() => setAddItemCat(null)}>Batal</Button>
                        <Button className="flex-1 rounded-xl bg-blue-600 hover:bg-blue-700" onClick={confirmAddItem} disabled={!newItemLabel.trim()}>Tambah</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </InspectorLayout>
    );
}
