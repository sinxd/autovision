/**
 * Data contoh (dummy) untuk keperluan screenshot buku TA.
 *
 * Jalankan dari folder backend:
 *   node scripts/seedScreenshot.js           -> isi data contoh
 *   node scripts/seedScreenshot.js --hapus   -> hapus SEMUA data yang dibuat skrip ini
 *
 * Yang dibuat:
 *  - 8 customer + 2 inspektor contoh (password: password123), bila emailnya belum ada.
 *  - Untuk customer iwakpanggang5@gmail.com: 4 inspeksi selesai (untuk Perbandingan),
 *    1 booking terkonfirmasi BESOK (memicu email pengingat UF-11), 1 booking lunas yang
 *    menunggu penugasan inspektor, dan 1 booking belum dibayar.
 *  - Untuk inspektor inspector@gmail.com: 8 inspeksi selesai beserta rating & ulasan,
 *    1 laporan menunggu verifikasi admin, 2 tugas mendatang, fee/saldo, dan klaim pencairan.
 *  - Riwayat booking lain yang tersebar ±7 bulan ke belakang agar grafik dashboard admin terisi.
 *
 * Semua id yang dibuat dicatat di scripts/.seed-screenshot.json, sehingga --hapus hanya
 * menghapus data contoh dan tidak menyentuh data lain.
 * Inspeksi contoh TIDAK memiliki foto, jadi jangan dipakai untuk screenshot laporan/PDF.
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { decodeWMI } = require('../utils/vinDecoder');

const MANIFEST = path.join(__dirname, '.seed-screenshot.json');
const EMAIL_CUSTOMER = 'iwakpanggang5@gmail.com';
const EMAIL_INSPEKTOR = 'inspector@gmail.com';
const PASSWORD = 'password123';

// ─── Utilitas ────────────────────────────────────────────────────────────────
let seed = 20261023;
const rnd = () => { // mulberry32: hasil acak tetap sama setiap kali dijalankan
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const antara = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const WIB = 7 * 3600 * 1000;
const sekarang = new Date();
// Tanggal/jam dalam WIB sebagai string MySQL.
const fmt = (d) => new Date(d.getTime() + WIB).toISOString().slice(0, 19).replace('T', ' ');
const tgl = (d) => fmt(d).slice(0, 10);
// Hari ke-n dari hari ini (WIB) pada jam tertentu.
const hari = (n, jam = 10, menit = 0) => {
  const w = new Date(sekarang.getTime() + WIB);
  w.setUTCHours(jam, menit, 0, 0);
  w.setUTCDate(w.getUTCDate() + n);
  return new Date(w.getTime() - WIB);
};
const tambahJam = (d, j) => new Date(d.getTime() + j * 3600 * 1000);
const rupiah = (n) => Number(n).toLocaleString('id-ID');

// ─── Definisi checklist (disalin dari InspectorInspection.tsx) ──────────────
const CAR = {
  exterior: ['Kondisi Cat', 'Panel Bodi', 'Pintu', 'Kaca Depan & Belakang', 'Kaca Samping & Karet Kaca', 'Wiper & Washer', 'Lampu', 'Spion', 'Bullhead/Apron', 'Indikasi Bekas Banjir', 'Kelengkapan: Ban Serep, Dongkrak & Toolkit'],
  interior: ['Dashboard', 'Jok', 'Panel Pintu', 'Plafon', 'Karpet', 'Konsol Tengah', 'Sistem Audio', 'AC', 'Kisi AC', 'Speedometer & MID (Multi Information Display)', 'Power Window & Central Lock', 'Klakson', 'Setir/Kemudi', 'Sabuk Pengaman'],
  engine: ['Kondisi Mesin', 'Oli Mesin', 'Sistem Pendingin', 'Aki & Kelistrikan', 'Knalpot', 'Diagnostic Scan (OBD): Kode Error'],
  kakikaki: ['Sistem Pengereman', 'Kampas Rem', 'Rem Parkir/Rem Tangan', 'Suspensi Depan', 'Suspensi Belakang', 'Tie Rod & Ball Joint', 'Link Stabilizer', 'Ban & Velg', 'Karat & Kebocoran Kolong (Underbody)', 'Test Drive: Pengereman & Kemudi'],
};
const MOTOR_FORMS = {
  matic: {
    exterior: ['Kondisi Cat', 'Cover Bodi & Dek', 'Rangka & Sasis', 'Lampu', 'Spion', 'Standar'],
    interior: ['Jok', 'Speedometer / Panel Digital', 'Stang/Kemudi', 'Kunci Kontak & Pengaman', 'Klakson & Sakelar', 'Handgrip', 'Grip Gas', 'Bagasi/Kompartemen'],
    engine: ['Kondisi Mesin', 'Suara Mesin', 'Oli Mesin', 'CVT', 'Kopling Sentrifugal', 'Sistem Pendingin', 'Aki & Kelistrikan', 'Knalpot', 'Starter', 'Test Drive: Akselerasi CVT'],
    kakikaki: ['Rem Depan', 'Rem Belakang', 'Komstir (Bearing Setang)', 'Bearing Roda', 'Ban & Velg Depan', 'Ban & Velg Belakang', 'Suspensi Depan', 'Suspensi Belakang', 'Test Drive: Pengereman & Handling'],
  },
  bebek: {
    exterior: ['Kondisi Cat', 'Bodi/Cover', 'Rangka Underbone', 'Lampu', 'Spion', 'Standar'],
    interior: ['Jok', 'Speedometer', 'Stang/Kemudi', 'Kunci Kontak & Pengaman', 'Klakson & Sakelar', 'Handgrip', 'Grip Gas'],
    engine: ['Kondisi Mesin', 'Suara Mesin', 'Oli Mesin', 'Kopling Otomatis & Perpindahan Gigi Rotary', 'Engkol / Kick Starter', 'Sistem Pendingin', 'Aki & Kelistrikan', 'Knalpot', 'Test Drive: Perpindahan Gigi'],
    kakikaki: ['Rem Depan', 'Rem Belakang', 'Komstir (Bearing Setang)', 'Bearing Roda', 'Ban & Velg Depan', 'Ban & Velg Belakang', 'Suspensi Depan', 'Suspensi Belakang', 'Rantai & Gir', 'Test Drive: Pengereman & Handling'],
  },
  trail: {
    exterior: ['Kondisi Cat', 'Bodi/Cover Plastik', 'Rangka & Sasis', 'Ground Clearance & Pelindung Mesin', 'Lampu', 'Spion', 'Standar Samping'],
    interior: ['Jok', 'Speedometer', 'Stang/Kemudi', 'Kunci Kontak & Pengaman', 'Klakson & Sakelar', 'Handgrip', 'Grip Gas'],
    engine: ['Kondisi Mesin', 'Suara Mesin', 'Oli Mesin', 'Kopling Manual', 'Perpindahan Gigi', 'Sistem Pendingin', 'Aki & Kelistrikan', 'Knalpot', 'Test Drive: Torsi & Tanjakan'],
    kakikaki: ['Rem Depan', 'Rem Belakang', 'Komstir (Bearing Setang)', 'Bearing Roda', 'Ban Pacul Depan & Velg Jari', 'Ban Pacul Belakang & Velg Jari', 'Suspensi Travel Panjang Depan', 'Suspensi Travel Panjang Belakang', 'Rantai & Gir', 'Test Drive: Handling Off-road'],
  },
  sport: {
    exterior: ['Kondisi Cat', 'Fairing & Aerodinamika', 'Rangka & Sasis', 'Lampu', 'Spion', 'Standar Samping'],
    interior: ['Jok', 'Speedometer / Panel Digital', 'Stang/Kemudi', 'Kunci Kontak & Pengaman', 'Klakson & Sakelar', 'Handgrip', 'Grip Gas'],
    engine: ['Kondisi Mesin', 'Suara Mesin', 'Oli Mesin', 'Radiator & Pendingin Cair', 'Kopling Manual', 'Perpindahan Gigi', 'Aki & Kelistrikan', 'Knalpot', 'Starter', 'Test Drive: Akselerasi & Perpindahan Gigi'],
    kakikaki: ['Rem Cakram Depan', 'Rem Cakram Belakang', 'Komstir (Bearing Setang)', 'Bearing Roda', 'Ban & Velg Depan', 'Ban & Velg Belakang', 'Suspensi Depan', 'Suspensi Belakang', 'Rantai & Gir', 'Test Drive: Pengereman & Handling'],
  },
};
// Item kondisional yang relevan untuk kendaraan contoh (semua bermesin bensin/diesel).
const KONDISIONAL = [
  { key: 'chassisladder', cat: 'kakikaki', label: 'Sasis Ladder Frame: Karat & Kelurusan', ok: (c, m) => !m && c.chassis === 'ladder' },
  { key: 'eps', cat: 'kakikaki', label: 'EPS: Motor & Sensor', ok: (c, m) => !m && c.powersteering === 'elektrik' },
  { key: 'hps', cat: 'kakikaki', label: 'Power Steering Hidraulik: Pompa & Kebocoran', ok: (c, m) => !m && c.powersteering === 'hidraulik' },
  { key: 'trans_at', cat: 'engine', label: 'Transmisi AT: Oli ATF, Hentakan & Torque Converter', ok: (c, m) => !m && c.transmission === 'matic' },
  { key: 'trans_at_sol', cat: 'engine', label: 'Solenoid Transmisi: Respons Perpindahan', ok: (c, m) => !m && c.transmission === 'matic' },
  { key: 'trans_cvt', cat: 'engine', label: 'Transmisi CVT: Sabuk & Puli, Gejala Selip/Judder', ok: (c, m) => !m && c.transmission === 'cvt' },
  { key: 'transmanual', cat: 'engine', label: 'Perpindahan Gigi Manual: Presisi & Sinkron', ok: (c, m) => !m && c.transmission === 'manual' },
  { key: 'kopling_manual', cat: 'engine', label: 'Kopling: Injakan & Selip', ok: (c, m) => !m && c.transmission === 'manual' },
  { key: 'kopling_kampas', cat: 'engine', label: 'Kampas Kopling: Ketebalan & Gejala Selip', ok: (c, m) => !m && c.transmission === 'manual' },
  { key: 'kopling_master', cat: 'engine', label: 'Master & Slave Silinder Kopling: Kebocoran', ok: (c, m) => !m && c.transmission === 'manual' },
  { key: 'td_ice', cat: 'engine', label: 'Test Drive: Akselerasi & Transmisi', ok: (c, m) => !m },
  { key: 'cool_airoli', cat: 'engine', label: 'Air Radiator: Indikasi Bercampur Oli', ok: (c, m) => !m },
  { key: 'cool_pompa', cat: 'engine', label: 'Pompa Air Radiator (Water Pump)', ok: (c, m) => !m },
  { key: 'cool_thermo', cat: 'engine', label: 'Thermostat: Kerja Buka-Tutup', ok: (c, m) => !m },
  { key: 'bensin_ign', cat: 'engine', label: 'Pengapian: Busi & Koil', ok: (c, m) => !m && c.fuel === 'bensin' },
  { key: 'bensin_inj', cat: 'engine', label: 'Injeksi/Throttle Body & Filter Udara', ok: (c, m) => !m && c.fuel === 'bensin' },
  { key: 'bensin_emisi', cat: 'engine', label: 'Emisi Gas Buang', ok: (c, m) => !m && c.fuel === 'bensin' },
  { key: 'diesel_inj', cat: 'engine', label: 'Injektor & Pompa Injeksi', ok: (c, m) => !m && c.fuel === 'diesel' },
  { key: 'diesel_turbo', cat: 'engine', label: 'Turbo & Intercooler', ok: (c, m) => !m && c.fuel === 'diesel' },
  { key: 'diesel_glow', cat: 'engine', label: 'Glow Plug', ok: (c, m) => !m && c.fuel === 'diesel' },
  { key: 'diesel_filter', cat: 'engine', label: 'Filter Solar & Water Separator', ok: (c, m) => !m && c.fuel === 'diesel' },
  { key: 'diesel_asap', cat: 'engine', label: 'Warna Asap Knalpot', ok: (c, m) => !m && c.fuel === 'diesel' },
  { key: 'fwd_cv', cat: 'kakikaki', label: 'CV Joint/As Roda Depan', ok: (c, m) => !m && c.drivetrain === 'fwd' },
  { key: 'fwd_boot', cat: 'kakikaki', label: 'Karet Boot As Roda', ok: (c, m) => !m && c.drivetrain === 'fwd' },
  { key: 'rwd_gardan', cat: 'kakikaki', label: 'Gardan Belakang & Oli Gardan', ok: (c, m) => !m && c.drivetrain === 'rwd' },
  { key: 'rwd_kopel', cat: 'kakikaki', label: 'As Kopel/Propeller Shaft & Cross Joint', ok: (c, m) => !m && c.drivetrain === 'rwd' },
  { key: 'tbw', cat: 'interior', label: 'Throttle-by-Wire: Sensor Gas & Riding Mode', ok: (c, m) => m && c.throttle === 'tbw' },
  { key: 'kabelgas', cat: 'interior', label: 'Tali Gas: Kelancaran & Free Play', ok: (c, m) => m && c.throttle === 'kabel' },
  { key: 'body_sedan_bagasi', cat: 'exterior', label: 'Bagasi Terpisah', ok: (c, m) => !m && c.bodytype === 'sedan' },
  { key: 'body_suv_kolong', cat: 'kakikaki', label: 'Ground Clearance & Proteksi Kolong', ok: (c, m) => !m && c.bodytype === 'suv' },
  { key: 'body_suv_roof', cat: 'exterior', label: 'Roof Rail & Atap', ok: (c, m) => !m && c.bodytype === 'suv' },
  { key: 'body_mpv_row3', cat: 'interior', label: 'Kursi Baris ke-3 & Mekanisme Lipat', ok: (c, m) => !m && c.bodytype === 'mpv' },
  { key: 'body_lcgc_fitur', cat: 'interior', label: 'Kelistrikan & Fitur Dasar', ok: (c, m) => !m && c.bodytype === 'lcgc' },
];

// ─── Catatan temuan per item ─────────────────────────────────────────────────
const CATATAN_BAIK = [
  'Kondisi baik, tidak ditemukan kerusakan.', 'Berfungsi normal sesuai standar.', 'Tidak ada temuan, kondisi terawat.',
  'Normal, tidak ada keausan berlebih.', 'Diperiksa dan berfungsi dengan baik.',
];
// [kata kunci, catatan cukup, catatan kurang, nama perbaikan, biaya mobil, biaya motor]
const TEMUAN = [
  ['cat', 'Baret halus di beberapa sisi, cat masih orisinal.', 'Terdapat bagian yang dicat ulang dengan warna sedikit berbeda.', 'Poles & touch up cat', 650000, 150000],
  ['panel bodi', 'Penyok kecil tanpa retak cat di satu panel.', 'Ditemukan dempul pada panel samping.', 'Perbaikan panel bodi', 1200000, 0],
  ['fairing', 'Baret halus pada fairing samping.', 'Fairing retak di bagian bawah.', 'Perbaikan fairing', 0, 350000],
  ['cover', 'Baret pemakaian pada cover bodi.', 'Klip cover bodi patah sebagian.', 'Ganti klip & cover bodi', 0, 120000],
  ['kaca', 'Baret halus pada kaca, tidak mengganggu pandangan.', 'Kaca retak rambut di sudut bawah.', 'Ganti kaca', 1500000, 0],
  ['wiper', 'Karet wiper mulai keras dan meninggalkan bekas.', 'Wiper tidak menyapu bersih.', 'Ganti karet wiper', 120000, 0],
  ['lampu', 'Mika lampu mulai menguning.', 'Salah satu lampu sein tidak menyala.', 'Perbaikan lampu', 350000, 90000],
  ['jok', 'Jok ada noda ringan, busa masih padat.', 'Kulit jok sobek kecil di sisi pengemudi.', 'Perbaikan jok', 450000, 150000],
  ['karpet', 'Karpet kusam, perlu dicuci.', 'Karpet lembap di bagian belakang.', 'Cuci & keringkan karpet', 250000, 0],
  ['ac', 'Hembusan AC kurang dingin pada siang hari.', 'AC tidak dingin, kemungkinan freon berkurang.', 'Servis AC & isi freon', 550000, 0],
  ['audio', 'Salah satu speaker suara kurang jernih.', 'Head unit tidak menyala.', 'Perbaikan sistem audio', 400000, 0],
  ['power window', 'Power window belakang kiri bergerak lambat.', 'Central lock pintu belakang tidak berfungsi.', 'Perbaikan power window', 450000, 0],
  ['handgrip', 'Handgrip mulai aus ringan.', 'Handgrip sobek.', 'Ganti handgrip', 0, 60000],
  ['oli', 'Warna oli mulai gelap, disarankan ganti dalam waktu dekat.', 'Oli kotor dan di bawah batas minimum.', 'Ganti oli mesin', 450000, 75000],
  ['kondisi mesin', 'Rembesan oli tipis di sekitar tutup klep.', 'Rembesan oli di gasket kepala silinder.', 'Ganti gasket tutup klep', 350000, 150000],
  ['suara mesin', 'Suara klep sedikit kasar saat mesin dingin.', 'Terdengar knocking saat akselerasi.', 'Setel klep', 0, 120000],
  ['aki', 'Tegangan aki 12,2 V, mulai lemah.', 'Aki soak, mesin sulit dinyalakan.', 'Ganti aki', 850000, 250000],
  ['pendingin', 'Air radiator sedikit di bawah batas.', 'Selang radiator getas dan rembes.', 'Kuras radiator & ganti selang', 350000, 120000],
  ['radiator', 'Air radiator sedikit di bawah batas.', 'Ditemukan rembesan pada radiator.', 'Perbaikan radiator', 450000, 150000],
  ['knalpot', 'Karat permukaan pada knalpot.', 'Knalpot bocor di sambungan.', 'Perbaikan knalpot', 400000, 150000],
  ['cvt', 'Terasa sedikit getar saat akselerasi awal.', 'Gejala selip saat tanjakan.', 'Servis CVT', 900000, 180000],
  ['kopling', 'Titik gigit kopling agak tinggi.', 'Kopling selip saat akselerasi.', 'Ganti kampas kopling', 1500000, 250000],
  ['transmisi', 'Perpindahan gigi agak keras saat dingin.', 'Terasa hentakan saat perpindahan gigi.', 'Ganti oli transmisi', 650000, 0],
  ['busi', 'Busi mulai kotor.', 'Busi aus dan pengapian tidak stabil.', 'Ganti busi', 200000, 40000],
  ['filter udara', 'Filter udara kotor.', 'Filter udara sangat kotor dan sobek.', 'Ganti filter udara', 150000, 60000],
  ['kampas rem', 'Kampas rem tersisa sekitar 40%.', 'Kampas rem tipis, perlu segera diganti.', 'Ganti kampas rem', 450000, 85000],
  ['rem', 'Pengereman sedikit dalam, perlu disetel.', 'Minyak rem keruh dan pengereman kurang pakem.', 'Ganti minyak rem & setel rem', 300000, 60000],
  ['suspensi', 'Peredaman mulai lembek pada jalan bergelombang.', 'Shockbreaker bocor.', 'Ganti shockbreaker', 1100000, 350000],
  ['shock', 'Peredaman mulai lembek.', 'Shockbreaker bocor.', 'Ganti shockbreaker', 1100000, 350000],
  ['tie rod', 'Terdapat sedikit oblak pada tie rod.', 'Tie rod oblak dan berbunyi.', 'Ganti tie rod end', 550000, 0],
  ['link stabilizer', 'Karet link stabilizer mulai getas.', 'Link stabilizer berbunyi saat melintasi polisi tidur.', 'Ganti link stabilizer', 350000, 0],
  ['ban', 'Ketebalan tapak sekitar 50%.', 'Ban retak rambut dan tapak tipis.', 'Ganti ban', 1600000, 450000],
  ['rantai', 'Rantai sedikit kendur.', 'Rantai dan gir aus.', 'Ganti rantai & gir', 0, 280000],
  ['komstir', 'Komstir sedikit berat saat belok.', 'Komstir oblak.', 'Ganti bearing komstir', 0, 150000],
  ['bearing', 'Bearing roda sedikit berbunyi.', 'Bearing roda oblak.', 'Ganti bearing roda', 400000, 120000],
  ['karat', 'Karat permukaan ringan di kolong.', 'Karat cukup tebal di beberapa titik kolong.', 'Anti karat kolong', 750000, 0],
  ['cv joint', 'Terdengar bunyi halus saat belok penuh.', 'CV joint berbunyi keras saat belok.', 'Ganti CV joint', 1200000, 0],
  ['boot', 'Karet boot as roda mulai retak.', 'Karet boot sobek, gemuk keluar.', 'Ganti karet boot', 250000, 0],
  ['gardan', 'Oli gardan perlu diganti.', 'Gardan berdengung pada kecepatan tinggi.', 'Ganti oli gardan', 300000, 0],
  ['spion', 'Engsel spion agak kendur.', 'Kaca spion retak.', 'Ganti kaca spion', 250000, 50000],
  ['speedometer', 'Lampu latar panel sedikit redup.', 'Salah satu indikator panel tidak menyala.', 'Perbaikan panel instrumen', 300000, 150000],
];
const temuan = (label) => TEMUAN.find(([k]) => label.toLowerCase().includes(k));

// ─── Penilaian (sama dengan aplikasi) ────────────────────────────────────────
const NILAI_STATUS = { baik: 4, cukup: 2.5, kurang: 1 };
const GRADE_NUM = { A: 5, B: 4, C: 3, D: 2 };
const gradeKategori = (items) => {
  const r = items.reduce((a, it) => a + NILAI_STATUS[it.status], 0) / items.length;
  return r >= 3.6 ? 'A' : r >= 3.1 ? 'B' : r >= 2.5 ? 'C' : 'D';
};
const gradeKeseluruhan = (gs) => {
  const n = gs.reduce((a, g) => a + GRADE_NUM[g], 0) / gs.length;
  return n >= 4.5 ? 'A' : n >= 3.5 ? 'B' : n >= 2.5 ? 'C' : 'D';
};

// Bangun checklist satu kategori. `mutu` = peluang item berstatus baik/cukup.
function buatChecklist(labels, autoItems, mutu, isMotor, perbaikan) {
  const [pBaik, pCukup] = { A: [0.92, 0.08], B: [0.7, 0.24], C: [0.48, 0.36] }[mutu];
  const semua = labels.map((l, i) => ({ id: i, label: l }))
    .concat(autoItems.map((a) => ({ id: `auto_${a.key}`, label: a.label, auto: a.key })));
  return semua.map((it) => {
    const r = rnd();
    let status = r < pBaik ? 'baik' : r < pBaik + pCukup ? 'cukup' : 'kurang';
    // Item tanpa contoh temuan spesifik memakai catatan umum.
    const t = temuan(it.label) || [null, 'Terdapat keausan ringan, masih berfungsi normal.',
      'Fungsi tidak optimal dan perlu diperbaiki.', `Perbaikan ${it.label.split(':')[0]}`, 250000, 100000];
    let note = pick(CATATAN_BAIK);
    if (status !== 'baik') {
      note = status === 'cukup' ? t[1] : t[2];
      const biaya = isMotor ? t[5] : t[4];
      if (status === 'kurang' && biaya > 0 && !perbaikan.some((p) => p.part === t[3])) perbaikan.push({ part: t[3], cost: biaya });
    }
    const out = { id: it.id, label: it.label, status, note, images: [] };
    if (it.auto) out.auto = it.auto;
    return out;
  });
}

// ─── Katalog kendaraan contoh ────────────────────────────────────────────────
// kat = kata kunci nama paket di vehicle_categories.
const KENDARAAN = {
  avanza: { tipe: 'mobil', merek: 'Toyota', model: 'Avanza', varian: '1.3 G MT', tahun: 2019, warna: 'Silver Metalik', kat: 'mpv', cc: '1329', wmi: 'MHF', kode: 'M1BA3', harga: 158000000,
    cfg: { bodytype: 'mpv', transmission: 'manual', chassis: 'monokok', origin: 'jepang', powersteering: 'elektrik', fuel: 'bensin', induction: 'na', drivetrain: 'rwd' } },
  xenia: { tipe: 'mobil', merek: 'Daihatsu', model: 'Xenia', varian: '1.3 X MT', tahun: 2019, warna: 'Putih', kat: 'mpv', cc: '1329', wmi: 'MHK', kode: 'F653R', harga: 145000000,
    cfg: { bodytype: 'mpv', transmission: 'manual', chassis: 'monokok', origin: 'jepang', powersteering: 'elektrik', fuel: 'bensin', induction: 'na', drivetrain: 'rwd' } },
  ertiga: { tipe: 'mobil', merek: 'Suzuki', model: 'Ertiga', varian: '1.5 GL MT', tahun: 2018, warna: 'Abu-abu Metalik', kat: 'mpv', cc: '1462', wmi: 'MHY', kode: 'ZWE81', harga: 152000000,
    cfg: { bodytype: 'mpv', transmission: 'manual', chassis: 'monokok', origin: 'jepang', powersteering: 'elektrik', fuel: 'bensin', induction: 'na', drivetrain: 'fwd' } },
  hrv: { tipe: 'mobil', merek: 'Honda', model: 'HR-V', varian: '1.5 SE CVT', tahun: 2022, warna: 'Hitam Mutiara', kat: 'suv', cc: '1498', wmi: 'MHR', kode: 'RV3AT', harga: 345000000,
    cfg: { bodytype: 'suv', transmission: 'cvt', chassis: 'monokok', origin: 'jepang', powersteering: 'elektrik', fuel: 'bensin', induction: 'na', drivetrain: 'fwd' } },
  rush: { tipe: 'mobil', merek: 'Toyota', model: 'Rush', varian: '1.5 G AT', tahun: 2021, warna: 'Putih', kat: 'suv', cc: '1496', wmi: 'MHF', kode: 'F800R', harga: 228000000,
    cfg: { bodytype: 'suv', transmission: 'matic', chassis: 'ladder', origin: 'jepang', powersteering: 'elektrik', fuel: 'bensin', induction: 'na', drivetrain: 'rwd' } },
  brio: { tipe: 'mobil', merek: 'Honda', model: 'Brio', varian: '1.2 RS CVT', tahun: 2020, warna: 'Kuning', kat: 'kecil', cc: '1199', wmi: 'MHR', kode: 'DD1GM', harga: 158000000,
    cfg: { bodytype: 'lcgc', transmission: 'cvt', chassis: 'monokok', origin: 'jepang', powersteering: 'elektrik', fuel: 'bensin', induction: 'na', drivetrain: 'fwd' } },
  jazz: { tipe: 'mobil', merek: 'Honda', model: 'Jazz', varian: '1.5 RS CVT', tahun: 2017, warna: 'Merah', kat: 'kecil', cc: '1497', wmi: 'MHR', kode: 'GK5BN', harga: 185000000,
    cfg: { bodytype: 'lcgc', transmission: 'cvt', chassis: 'monokok', origin: 'jepang', powersteering: 'elektrik', fuel: 'bensin', induction: 'na', drivetrain: 'fwd' } },
  innova: { tipe: 'mobil', merek: 'Toyota', model: 'Innova Reborn', varian: '2.4 G AT Diesel', tahun: 2018, warna: 'Abu-abu Metalik', kat: 'mpv', cc: '2393', wmi: 'MHF', kode: 'GUN14', harga: 285000000,
    cfg: { bodytype: 'mpv', transmission: 'matic', chassis: 'ladder', origin: 'jepang', powersteering: 'hidraulik', fuel: 'diesel', induction: 'turbo', drivetrain: 'rwd' } },
  vario: { tipe: 'motor', merek: 'Honda', model: 'Vario 160', varian: 'CBS', tahun: 2023, warna: 'Hitam Doff', kat: 'matic', cc: '157', wmi: 'MH1', kode: 'KF411', harga: 24500000,
    cfg: { motortype: 'matic', transmission: 'matic', throttle: 'kabel' } },
  nmax: { tipe: 'motor', merek: 'Yamaha', model: 'NMAX', varian: 'ABS', tahun: 2022, warna: 'Abu-abu', kat: 'matic', cc: '155', wmi: 'MH3', kode: 'SG57E', harga: 28500000,
    cfg: { motortype: 'matic', transmission: 'matic', throttle: 'kabel' } },
  beat: { tipe: 'motor', merek: 'Honda', model: 'Beat', varian: 'CBS ISS', tahun: 2021, warna: 'Putih', kat: 'matic', cc: '110', wmi: 'MH1', kode: 'JM211', harga: 13500000,
    cfg: { motortype: 'matic', transmission: 'matic', throttle: 'kabel' } },
  scoopy: { tipe: 'motor', merek: 'Honda', model: 'Scoopy', varian: 'Prestige', tahun: 2022, warna: 'Krem', kat: 'matic', cc: '110', wmi: 'MH1', kode: 'JM311', harga: 19000000,
    cfg: { motortype: 'matic', transmission: 'matic', throttle: 'kabel' } },
  cbr: { tipe: 'motor', merek: 'Honda', model: 'CBR150R', varian: 'SE', tahun: 2021, warna: 'Merah', kat: 'sport', cc: '149', wmi: 'MH1', kode: 'KC191', harga: 30500000,
    cfg: { motortype: 'sport', transmission: 'kopling', throttle: 'kabel' } },
  ninja: { tipe: 'motor', merek: 'Kawasaki', model: 'Ninja 250', varian: 'FI ABS', tahun: 2019, warna: 'Hijau', kat: 'sport', cc: '249', wmi: 'MH4', kode: 'EX250', harga: 52000000,
    cfg: { motortype: 'sport', transmission: 'kopling', throttle: 'kabel' } },
  klx: { tipe: 'motor', merek: 'Kawasaki', model: 'KLX 150', varian: 'BF', tahun: 2020, warna: 'Hijau', kat: 'trail', cc: '144', wmi: 'MH4', kode: 'LX150', harga: 23500000,
    cfg: { motortype: 'trail', transmission: 'kopling', throttle: 'kabel' } },
  supra: { tipe: 'motor', merek: 'Honda', model: 'Supra X 125', varian: 'FI', tahun: 2018, warna: 'Hitam Merah', kat: 'bebek', cc: '125', wmi: 'MH1', kode: 'JB511', harga: 12500000,
    cfg: { motortype: 'bebek', transmission: 'bebek', throttle: 'kabel' } },
};
const KODE_TAHUN = { 2016: 'G', 2017: 'H', 2018: 'J', 2019: 'K', 2020: 'L', 2021: 'M', 2022: 'N', 2023: 'P', 2024: 'R', 2025: 'S' };
const angka = (n) => Array.from({ length: n }, () => antara(0, 9)).join('');
const HURUF = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const buatVIN = (k) => `${k.wmi}${k.kode}${antara(0, 9)}${KODE_TAHUN[k.tahun]}${pick(['K', 'J', 'B', 'S'])}${angka(6)}`;
const buatPlat = () => `${pick(['L', 'L', 'L', 'W'])} ${antara(1000, 9899)} ${pick(HURUF)}${pick(HURUF)}`;

const ALAMAT = [
  ['Jl. Raya Darmo Permai III No. 18, Dukuh Pakis, Surabaya', -7.2861, 112.6976],
  ['Jl. Manyar Kertoarjo No. 45, Mulyorejo, Surabaya', -7.2794, 112.7656],
  ['Jl. Ngagel Jaya Selatan No. 109, Gubeng, Surabaya', -7.2908, 112.7465],
  ['Jl. Raya Kertajaya Indah No. 79, Sukolilo, Surabaya', -7.2802, 112.7790],
  ['Jl. Mayjen Sungkono No. 89, Dukuh Pakis, Surabaya', -7.2938, 112.7152],
  ['Jl. Rungkut Industri Raya No. 10, Rungkut, Surabaya', -7.3335, 112.7616],
  ['Jl. Ahmad Yani No. 286, Wonocolo, Surabaya', -7.3241, 112.7313],
  ['Jl. Kenjeran No. 254, Tambaksari, Surabaya', -7.2462, 112.7593],
  ['Jl. Pakuwon Indah Lontar Timur No. 5, Sambikerep, Surabaya', -7.2735, 112.6620],
  ['Jl. Dharmahusada Indah Barat No. 21, Mulyorejo, Surabaya', -7.2687, 112.7684],
];
const CATATAN_BOOKING = [
  'Kendaraan ada di carport, mohon hubungi sebelum datang.', 'Saya sedang mempertimbangkan membeli unit ini dari penjual perorangan.',
  'Mohon cek riwayat banjir dan bekas tabrakan.', 'Lokasi di depan rumah penjual, parkir di pinggir jalan.', null, null,
];
const ULASAN = {
  5: ['Inspektornya teliti dan ramah, semua temuan dijelaskan dengan jelas.', 'Datang tepat waktu, laporan lengkap dan mudah dipahami.',
    'Sangat membantu sebelum beli, jadi tahu kondisi sebenarnya.', 'Penjelasannya detail, sampai ditunjukkan bagian yang bermasalah.',
    'Profesional, hasil inspeksi sesuai kondisi saat saya cek ulang.'],
  3: ['Hasil inspeksi cukup jelas, tetapi jadwal sempat mundur satu jam.'],
  4: ['Pemeriksaan teliti, hanya datang sedikit terlambat.', 'Laporannya bagus, semoga ke depan lebih cepat terbit.',
    'Cukup puas, penjelasan soal kaki-kaki sangat membantu.'],
};
const PEMBAYARAN = ['bank_transfer', 'qris', 'gopay', 'bank_transfer', 'credit_card'];

// ─── Hapus ───────────────────────────────────────────────────────────────────
async function hapus(db) {
  if (!fs.existsSync(MANIFEST)) { console.log('Tidak ada data contoh yang tercatat.'); return; }
  const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const del = async (sql, ids) => { if (ids.length) { const [r] = await db.query(sql, [ids]); return r.affectedRows; } return 0; };
  const b = m.bookings, u = m.users;
  const n = {
    ulasan: await del('DELETE FROM inspector_reviews WHERE booking_id IN (?)', b),
    saldo: await del('DELETE FROM wallet_transactions WHERE id IN (?)', m.wallet) + await del('DELETE FROM wallet_transactions WHERE booking_id IN (?)', b),
    refund: await del('DELETE FROM refunds WHERE booking_id IN (?)', b),
    chat: await del('DELETE FROM chats WHERE id IN (?)', m.chats) + await del('DELETE FROM chats WHERE booking_id IN (?)', b),
    notifikasi: await del('DELETE FROM notifications WHERE id IN (?)', m.notifications) + await del('DELETE FROM notifications WHERE booking_id IN (?)', b),
    log: await del('DELETE FROM activity_logs WHERE id IN (?)', m.logs),
    inspeksi: await del('DELETE FROM inspections WHERE booking_id IN (?)', b),
    booking: await del('DELETE FROM bookings WHERE id IN (?)', b),
  };
  if (u.length) {
    await del('DELETE FROM notifications WHERE user_id IN (?)', u);
    await db.query('DELETE FROM chats WHERE sender_id IN (?) OR receiver_id IN (?)', [u, u]);
    await del('DELETE FROM wallet_transactions WHERE inspector_id IN (?)', u);
    n.user = await del('DELETE FROM users WHERE id IN (?)', u);
  }
  fs.unlinkSync(MANIFEST);
  console.log('Data contoh dihapus:', n);
}

// ─── Isi data ────────────────────────────────────────────────────────────────
async function isi(db) {
  if (fs.existsSync(MANIFEST)) {
    console.log('Data contoh sudah pernah dibuat. Jalankan dengan --hapus terlebih dahulu bila ingin membuat ulang.');
    return;
  }
  const m = { users: [], bookings: [], wallet: [], chats: [], notifications: [], logs: [] };
  const simpanManifest = () => fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 1));
  try {
    await isiData(db, m, simpanManifest);
  } finally {
    // Selalu dicatat, juga bila proses gagal di tengah, agar --hapus bisa membersihkan sisanya.
    if (Object.values(m).some((a) => a.length)) simpanManifest();
  }
}

async function isiData(db, m, simpanManifest) {

  const satu = async (sql, p) => (await db.query(sql, p))[0][0];
  const cust = await satu('SELECT id, name FROM users WHERE email = ?', [EMAIL_CUSTOMER]);
  const insp = await satu('SELECT * FROM users WHERE email = ?', [EMAIL_INSPEKTOR]);
  const admin = await satu("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  if (!cust || !insp || !admin) throw new Error(`Akun ${EMAIL_CUSTOMER}, ${EMAIL_INSPEKTOR}, atau admin tidak ditemukan.`);
  const kota = (await satu("SELECT id FROM cities WHERE name LIKE '%Surabaya%' LIMIT 1")) || (await satu('SELECT id FROM cities ORDER BY id LIMIT 1'));
  const [kategori] = await db.query('SELECT id, name, price FROM vehicle_categories');
  const cariKategori = (kat) => {
    const k = kategori.find((c) => c.name.toLowerCase().includes(kat));
    if (!k) throw new Error(`Paket "${kat}" tidak ditemukan di vehicle_categories.`);
    return k;
  };
  const [bengkel] = await db.query('SELECT id, vehicle_type, city_id FROM workshops WHERE is_active = 1 OR is_active IS NULL')
    .catch(() => db.query('SELECT id, vehicle_type, city_id FROM workshops'));

  // Pengguna contoh
  const hash = await bcrypt.hash(PASSWORD, 10);
  const pengguna = async (name, email, role, phone) => {
    const ada = await satu('SELECT id, name FROM users WHERE email = ?', [email]);
    if (ada) return ada;
    const [r] = await db.query(
      `INSERT INTO users (name, email, password, phone, role, is_active, is_verified, city_id, created_at)
       VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)`,
      [name, email, hash, phone, role, kota.id, fmt(hari(-antara(200, 230)))]);
    m.users.push(r.insertId); simpanManifest();
    return { id: r.insertId, name };
  };
  const C = {};
  for (const [k, nama, hp] of [
    ['rizky', 'Rizky Pratama', '081234500101'], ['dewi', 'Dewi Lestari', '081234500102'],
    ['hendra', 'Hendra Gunawan', '081234500103'], ['maria', 'Maria Natalia', '081234500104'],
    ['fajar', 'Fajar Nugroho', '081234500105'], ['yohanes', 'Yohanes Setiawan', '081234500106'],
    ['linda', 'Linda Kurniawati', '081234500107'], ['bayu', 'Bayu Saputra', '081234500108'],
  ]) C[k] = await pengguna(nama, `${nama.toLowerCase().replace(' ', '.')}@example.com`, 'customer', hp);
  const andi = (await satu("SELECT id, name FROM users WHERE email = 'andi@example.com' AND role = 'inspector'"))
    || await pengguna('Andi Wijaya', 'andi.wijaya@example.com', 'inspector', '081234500201');
  const rudi = await pengguna('Rudi Hartono', 'rudi.hartono@example.com', 'inspector', '081234500202');
  const yusuf = await pengguna('Yusuf Ramadhan', 'yusuf.ramadhan@example.com', 'inspector', '081234500203');

  const notif = async (userId, title, message, type, bookingId, waktu, dibaca) => {
    const [r] = await db.query(
      'INSERT INTO notifications (user_id, title, message, type, is_read, booking_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, title, message, type, dibaca ? 1 : 0, bookingId, fmt(waktu)]);
    m.notifications.push(r.insertId);
  };
  const log = async (action, detail, waktu) => {
    const [r] = await db.query('INSERT INTO activity_logs (user_id, action, detail, created_at) VALUES (?, ?, ?, ?)',
      [admin.id, action, detail, fmt(waktu)]);
    m.logs.push(r.insertId);
  };

  const ringkas = { booking: 0, inspeksi: 0, ulasan: 0 };
  /**
   * Buat satu booking beserta turunannya.
   * o: { cust, k (kunci KENDARAAN), dibuat (Date), jadwal (Date), status, bayar,
   *      insp, terima, mutu ('A'|'B'|'C'), rating, ulasan, reminder }
   */
  async function booking(o) {
    const k = KENDARAAN[o.k];
    const kat = cariKategori(k.kat);
    const isMotor = k.tipe === 'motor';
    const [lokasi, lat, lng] = pick(ALAMAT);
    const plat = buatPlat();
    let nomor = `BK-${o.dibuat.getTime() + antara(0, 999)}`;
    const merek = await satu('SELECT id FROM car_brands WHERE name = ? AND (vehicle_type = ? OR vehicle_type IS NULL) LIMIT 1', [k.merek, k.tipe]);
    const model = merek ? await satu('SELECT id FROM car_models WHERE brand_id = ? AND name = ? LIMIT 1', [merek.id, k.model]) : null;
    const varian = model ? await satu('SELECT id FROM car_variants WHERE model_id = ? AND name = ? LIMIT 1', [model.id, k.varian]) : null;
    const lunas = o.bayar === 'paid';
    const reminder = o.reminder === false ? 0 : 1; // 1 = jangan kirim email pengingat untuk data contoh
    const [r] = await db.query(
      `INSERT INTO bookings (booking_number, vehicle_type, customer_id, inspector_id, city_id, address, car_brand_id, car_model_id,
         car_variant_id, car_year, car_color, plate_number, scheduled_date, scheduled_time, status, notes, created_at,
         payment_status, inspection_price, latitude, longitude, reminder_h1_sent, reminder_soon_sent, contact_phone,
         inspector_accepted, midtrans_order_id, category_id, payment_type, midtrans_transaction_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nomor, k.tipe, o.cust.id, o.insp ? o.insp.id : null, kota.id, lokasi, merek?.id || null, model?.id || null,
        varian?.id || null, k.tahun, k.warna, plat, tgl(o.jadwal), fmt(o.jadwal).slice(11, 16) + ':00', o.status,
        pick(CATATAN_BOOKING), fmt(o.dibuat), o.bayar, kat.price, lat + (rnd() - 0.5) / 200, lng + (rnd() - 0.5) / 200,
        reminder, reminder, `08${angka(10)}`, o.terima ? 1 : 0,
        lunas ? `${nomor}-${o.dibuat.getTime().toString(36)}` : null, kat.id,
        lunas ? pick(PEMBAYARAN) : null,
        lunas ? `${angka(8)}-${angka(4)}-4${angka(3)}-a${angka(3)}-${angka(12)}` : null]);
    const bookingId = r.insertId;
    m.bookings.push(bookingId); simpanManifest(); ringkas.booking++;
    const bayarPada = tambahJam(o.dibuat, 0.2);
    if (lunas) await notif(o.cust.id, 'Pembayaran Berhasil!', `Pembayaran untuk booking ${nomor} telah kami terima.`, 'success', bookingId, bayarPada, true);

    if (o.insp) {
      const ditugaskan = tambahJam(o.dibuat, antara(2, 20));
      await log('Menugaskan Inspektor', `Menugaskan inspektor (ID ${o.insp.id}) ke booking ID ${bookingId}`, ditugaskan);
      const baru = o.status === 'confirmed';
      await notif(o.insp.id, 'Tugas Inspeksi Baru', `Anda ditugaskan untuk booking ${nomor} (${kat.name}).`, 'info', bookingId, ditugaskan, !baru);
      // Sapaan otomatis inspektor (format sama dengan utils/autoChat.js)
      const tanggal = new Date(tgl(o.jadwal) + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const pesan = `Halo, saya ${o.insp.name}, inspektor yang ditugaskan untuk pemesanan ${nomor}.\n\n`
        + `Rencana inspeksi:\n• Jadwal: ${tanggal}, pukul ${fmt(o.jadwal).slice(11, 16)} WIB\n• Paket: ${kat.name}\n• Lokasi: ${lokasi}\n`
        + '\nMohon pastikan kendaraan dalam keadaan tidak terkunci dan kunci tersedia saat saya tiba. '
        + 'Bila ada perubahan lokasi, akses masuk, atau hal lain yang perlu saya ketahui, silakan sampaikan lewat percakapan ini. Terima kasih.';
      const [ch] = await db.query('INSERT INTO chats (booking_id, sender_id, receiver_id, message, is_read, created_at) VALUES (?, ?, ?, ?, 1, ?)',
        [bookingId, o.insp.id, o.cust.id, pesan, fmt(tambahJam(ditugaskan, 0.1))]);
      m.chats.push(ch.insertId);
    }

    if (['completed', 'pending_review'].includes(o.status)) {
      const cfg = k.cfg;
      const form = isMotor ? MOTOR_FORMS[cfg.motortype] : CAR;
      const autoUntuk = (cat) => KONDISIONAL.filter((c) => c.cat === cat && c.ok(cfg, isMotor));
      // Ulangi pembuatan checklist sampai nilai keseluruhan sama dengan mutu yang diminta.
      let perbaikan, cl, g, overall;
      for (let coba = 0; coba < 200; coba++) {
        perbaikan = []; cl = {};
        for (const cat of ['exterior', 'interior', 'engine', 'kakikaki']) cl[cat] = buatChecklist(form[cat], autoUntuk(cat), o.mutu, isMotor, perbaikan);
        g = { ext: gradeKategori(cl.exterior), int: gradeKategori(cl.interior), eng: gradeKategori(cl.engine), kaki: gradeKategori(cl.kakikaki) };
        overall = gradeKeseluruhan([g.ext, g.int, g.eng, g.kaki]);
        // Nilai A tidak dibuat sempurna di semua kategori agar terlihat wajar.
        const semuaA = [g.ext, g.int, g.eng, g.kaki].every((x) => x === 'A');
        if (overall === o.mutu && !(o.mutu === 'A' && semuaA && coba < 150)) break;
      }
      const faktor = { A: 1.0, B: 0.95, C: 0.88, D: 0.8 }[overall];
      const bulat = isMotor ? 100000 : 500000;
      const harga = Math.round((k.harga * faktor) / bulat) * bulat;
      const umur = 2026 - k.tahun;
      const odo = Math.max(3000, umur * (isMotor ? 7000 : 13000) + antara(-3000, 6000));
      const temuanUtama = [...cl.exterior, ...cl.interior, ...cl.engine, ...cl.kakikaki].filter((it) => it.status !== 'baik');
      const verdict = { A: 'dalam kondisi sangat baik dan terawat', B: 'dalam kondisi baik dan layak pakai', C: 'cukup layak namun memerlukan beberapa perbaikan', D: 'memerlukan perbaikan menyeluruh' }[overall];
      const catatan = `Secara umum ${isMotor ? 'motor' : 'mobil'} ${verdict}. Tidak ditemukan indikasi bekas banjir maupun bekas tabrakan berat.`
        + (temuanUtama.length ? ` Temuan utama: ${temuanUtama.slice(0, 4).map((t) => t.label.toLowerCase()).join(', ')}.` : '');
      const saran = perbaikan.length
        ? `Disarankan melakukan ${perbaikan.slice(0, 3).map((p) => p.part.toLowerCase()).join(', ')} sebelum kendaraan digunakan harian. Gunakan temuan ini sebagai bahan negosiasi harga.`
        : 'Kendaraan dapat langsung digunakan. Lakukan servis berkala sesuai jadwal pabrikan.';
      const titik = [];
      const nTitik = { A: antara(0, 1), B: antara(1, 2), C: antara(2, 3) }[o.mutu];
      for (let i = 0; i < nTitik; i++) {
        const st = pick(['scratch', 'scratch', 'dent', 'repaint']);
        titik.push({ id: `p${i + 1}`, view: pick(['kiri', 'kanan', 'depan', 'belakang']), x: antara(20, 80), y: antara(30, 70), status: st,
          note: { scratch: 'Baret halus pemakaian', dent: 'Penyok kecil tanpa retak cat', repaint: 'Indikasi cat ulang' }[st] });
      }
      const rekomendasiBengkel = bengkel.filter((w) => (w.vehicle_type === k.tipe || w.vehicle_type === 'semua') && (!w.city_id || w.city_id === kota.id))
        .slice(0, 2).map((w) => w.id);
      const vin = buatVIN(k);
      const selesai = tambahJam(o.jadwal, 2 + rnd());
      await db.query(
        `INSERT INTO inspections (inspection_number, vehicle_type, booking_id, inspector_id, status, plate_number, brand, model, transmission,
           body_type, year, engine_size, chassis_number, engine_number, exterior_color, interior_color, interior_material, fuel, odometer,
           tax_valid_until, ownership, ownership_number, last_service_km, last_service_date, interior_score, exterior_score, engine_score,
           overall_score, notes, recommendations, estimated_price, images, exterior_checklist, interior_checklist, engine_checklist,
           body_diagram, inspection_date, completed_at, created_at, repair_items, vin, vin_manufacturer, samsat_status,
           recommended_workshops, vehicle_config, kakikaki_checklist, kakikaki_score, car_brand_id, car_model_id, car_variant_id,
           odometer_unit, variant)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [`INS-${selesai.getTime()}${angka(3)}`, k.tipe, bookingId, o.insp.id, o.status, plat, k.merek, k.model, cfg.transmission,
          isMotor ? null : cfg.bodytype, k.tahun, k.cc, vin, `${k.kode.slice(0, 3)}${pick(HURUF)}-${angka(6)}`, k.warna,
          isMotor ? null : pick(['Hitam', 'Abu-abu', 'Krem']), isMotor ? null : pick(['Fabric', 'Kulit Sintetis']), cfg.fuel || 'bensin', odo,
          tgl(hari(antara(30, 330))), 'pribadi', antara(1, 2), odo - antara(500, 4000), tgl(hari(-antara(30, 150))),
          g.int, g.ext, g.eng, overall, catatan, saran, harga, '{}', JSON.stringify(cl.exterior), JSON.stringify(cl.interior),
          JSON.stringify(cl.engine), JSON.stringify(titik), tgl(o.jadwal), fmt(selesai), fmt(o.jadwal), JSON.stringify(perbaikan),
          vin, decodeWMI(vin), 'valid', JSON.stringify(rekomendasiBengkel), JSON.stringify(cfg), JSON.stringify(cl.kakikaki), g.kaki,
          merek?.id || null, model?.id || null, varian?.id || null, 'km', k.varian]);
      ringkas.inspeksi++;

      if (o.status === 'completed') {
        const verif = tambahJam(selesai, antara(2, 20));
        await log('Verifikasi Inspeksi', `Memverifikasi inspeksi untuk booking ID ${bookingId}`, verif);
        await notif(o.cust.id, 'Inspeksi Selesai', `Laporan inspeksi untuk booking ${nomor} telah tersedia.`, 'success', bookingId, verif, true);
        const persen = 70;
        const fee = Math.round((Number(kat.price) * persen) / 100);
        const [w] = await db.query(
          `INSERT INTO wallet_transactions (inspector_id, type, amount, status, booking_id, note, created_at)
           VALUES (?, 'earning', ?, 'approved', ?, ?, ?)`,
          [o.insp.id, fee, bookingId, `Fee inspeksi ${k.tipe} — ${persen}% dari Rp ${rupiah(Number(kat.price))}`, fmt(verif)]);
        m.wallet.push(w.insertId);
        if (o.rating) {
          await db.query('INSERT INTO inspector_reviews (booking_id, inspector_id, customer_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            [bookingId, o.insp.id, o.cust.id, o.rating, o.ulasan === false ? null : pick(ULASAN[o.rating]), fmt(tambahJam(verif, antara(3, 30)))]);
          ringkas.ulasan++;
        }
      }
    }
    simpanManifest();
    return bookingId;
  }

  // ── 1. Customer iwakpanggang5@gmail.com ──
  await booking({ cust, k: 'vario', dibuat: hari(-96, 9, 12), jadwal: hari(-92, 10), status: 'completed', bayar: 'paid', insp: yusuf, terima: 1, mutu: 'A', rating: 5 });
  await booking({ cust, k: 'avanza', dibuat: hari(-63, 19, 40), jadwal: hari(-58, 10), status: 'completed', bayar: 'paid', insp: andi, terima: 1, mutu: 'C', rating: 4 });
  await booking({ cust, k: 'xenia', dibuat: hari(-41, 20, 5), jadwal: hari(-37, 13), status: 'completed', bayar: 'paid', insp, terima: 1, mutu: 'B', rating: 5 });
  await booking({ cust, k: 'ertiga', dibuat: hari(-22, 8, 30), jadwal: hari(-18, 9), status: 'completed', bayar: 'paid', insp: rudi, terima: 1, mutu: 'A' }); // belum diulas
  // Jadwal BESOK, pengingat sengaja belum terkirim -> email pengingat (UF-11) terkirim ≤15 menit setelah backend berjalan.
  await booking({ cust, k: 'hrv', dibuat: hari(-2, 21, 15), jadwal: hari(1, 10), status: 'confirmed', bayar: 'paid', insp, terima: 1, reminder: false });
  await booking({ cust, k: 'rush', dibuat: hari(-1, 16, 20), jadwal: hari(5, 14), status: 'pending', bayar: 'paid' }); // menunggu penugasan
  await booking({ cust, k: 'nmax', dibuat: tambahJam(sekarang, -1), jadwal: hari(7, 9), status: 'pending', bayar: 'unpaid' });

  // ── 2. Inspektor inspector@gmail.com ──
  const tugasInsp = [
    [C.rizky, 'jazz', -178, 'B', 5], [C.dewi, 'beat', -150, 'A', 5], [C.hendra, 'innova', -121, 'B', 4], [C.maria, 'scoopy', -99, 'A', 5],
    [C.fajar, 'cbr', -74, 'B', 5], [C.yohanes, 'brio', -47, 'B', 4], [C.linda, 'nmax', -29, 'A', 5], [C.bayu, 'ninja', -12, 'C', 5],
  ];
  for (const [c, k, d, mutu, rating] of tugasInsp) {
    await booking({ cust: c, k, dibuat: hari(d - antara(3, 5), antara(8, 20), antara(0, 59)), jadwal: hari(d, pick([9, 10, 13, 15])), status: 'completed', bayar: 'paid', insp, terima: 1, mutu, rating });
  }
  await booking({ cust: C.rizky, k: 'brio', dibuat: hari(-4, 10, 5), jadwal: hari(-1, 10), status: 'pending_review', bayar: 'paid', insp, terima: 1, mutu: 'B' });
  await booking({ cust: C.dewi, k: 'scoopy', dibuat: hari(-1, 8, 45), jadwal: hari(2, 9), status: 'confirmed', bayar: 'paid', insp, terima: 1 });
  await booking({ cust: C.hendra, k: 'cbr', dibuat: hari(-1, 13, 10), jadwal: hari(4, 15), status: 'confirmed', bayar: 'paid', insp, terima: 0 });

  // ── 3. Inspektor lain ──
  for (const [ins, c, k, d, mutu, rating] of [
    [andi, C.maria, 'avanza', -200, 'B', 5], [andi, C.fajar, 'supra', -133, 'C', 4], [andi, C.linda, 'hrv', -65, 'A', 5], [andi, C.bayu, 'vario', -20, 'B', 4],
    [rudi, C.yohanes, 'klx', -160, 'B', 4], [rudi, C.rizky, 'rush', -88, 'B', 5], [rudi, C.hendra, 'ertiga', -33, 'C', 3],
    [yusuf, C.dewi, 'xenia', -142, 'A', 5], [yusuf, C.maria, 'ninja', -54, 'B', 4],
  ]) {
    await booking({ cust: c, k, dibuat: hari(d - antara(3, 6), antara(8, 20), antara(0, 59)), jadwal: hari(d, pick([9, 10, 13, 15])), status: 'completed', bayar: 'paid', insp: ins, terima: 1, mutu, rating });
  }
  await booking({ cust: C.yohanes, k: 'beat', dibuat: hari(-3, 18, 0), jadwal: hari(0, 13), status: 'confirmed', bayar: 'paid', insp: andi, terima: 1 });
  await booking({ cust: C.linda, k: 'jazz', dibuat: tambahJam(sekarang, -5), jadwal: hari(6, 10), status: 'pending', bayar: 'paid' });

  // ── 3b. Riwayat tambahan agar grafik bulanan dashboard admin terisi ──
  const pelanggan = Object.values(C);
  const inspektorLain = [andi, rudi, yusuf];
  const kunci = Object.keys(KENDARAAN);
  for (let d = -205; d <= -15; d += antara(9, 14)) {
    await booking({ cust: pick(pelanggan), k: pick(kunci), dibuat: hari(d - antara(2, 5), antara(8, 20), antara(0, 59)),
      jadwal: hari(d, pick([9, 10, 13, 15])), status: 'completed', bayar: 'paid', insp: pick(inspektorLain), terima: 1,
      mutu: pick(['A', 'B', 'B', 'B', 'C']), rating: pick([5, 5, 4, 4, 5, 3]) });
  }

  // ── 4. Booking batal/kedaluwarsa (mengisi statistik) ──
  for (const [c, k, d] of [[C.bayu, 'innova', -170], [C.fajar, 'klx', -110], [C.yohanes, 'avanza', -80], [C.maria, 'brio', -45], [C.dewi, 'cbr', -26], [C.hendra, 'nmax', -8]]) {
    await booking({ cust: c, k, dibuat: hari(d, antara(8, 21), antara(0, 59)), jadwal: hari(d + 4, 10), status: 'cancelled', bayar: 'expired' });
  }

  // ── 5. Klaim pencairan inspector@gmail.com ──
  // Kolom rekening pada klaim baru ada setelah perbaikan-9 terpasang dan backend dijalankan ulang.
  const [kolomRek] = await db.query("SHOW COLUMNS FROM wallet_transactions LIKE 'bank_name'");
  if (kolomRek.length === 0) {
    console.log('Lewati klaim pencairan: kolom rekening belum ada (pasang perbaikan-9 lalu jalankan ulang backend).');
  } else {
  const rek = {
    bank: insp.bank_name || 'BCA', no: insp.bank_account_number || '1234567890', nama: insp.bank_account_name || insp.name,
  };
  const [w1] = await db.query(
    `INSERT INTO wallet_transactions (inspector_id, type, amount, status, note, bank_name, bank_account_number, bank_account_name,
       admin_note, processed_by, processed_at, created_at)
     VALUES (?, 'claim', 300000, 'rejected', 'Pengajuan pencairan', ?, ?, ?, 'Nama pemilik rekening tidak sesuai dengan data inspektor.', ?, ?, ?)`,
    [insp.id, rek.bank, rek.no, rek.nama, admin.id, fmt(hari(-19, 11)), fmt(hari(-20, 21))]);
  const [w2] = await db.query(
    `INSERT INTO wallet_transactions (inspector_id, type, amount, status, note, bank_name, bank_account_number, bank_account_name, created_at)
     VALUES (?, 'claim', 500000, 'pending', 'Pengajuan pencairan', ?, ?, ?, ?)`,
    [insp.id, rek.bank, rek.no, rek.nama, fmt(tambahJam(sekarang, -3))]);
  m.wallet.push(w1.insertId, w2.insertId);
  simpanManifest();
  }

  console.log('Selesai. Ringkasan:', { ...ringkas, pengguna_baru: m.users.length });
  console.log(`Login akun contoh (customer/inspektor baru): email *@example.com, password "${PASSWORD}".`);
  console.log('Hapus semua data contoh: node scripts/seedScreenshot.js --hapus');
}

(async () => {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASS, database: process.env.DB_NAME,
    dateStrings: true, timezone: '+07:00', multipleStatements: false,
  });
  try {
    if (process.argv.includes('--hapus')) await hapus(db);
    else await isi(db);
  } catch (e) {
    console.error('Gagal:', e.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();
