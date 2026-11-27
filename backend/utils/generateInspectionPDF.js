const PDFDocument = require('pdfkit');
const path = require('path');
const fs   = require('fs');
const { KONTAK } = require('./sendEmail');
const { nilaiKesesuaian } = require('./rekomendasiHarga');

// Tampilan laporan PDF (26 Nov 2026): senada dengan email AutoVision — logo
// Lensa Roda, huruf Inter, garis putus-putus pemisah, panel abu-biru muda, dan
// blok kontak navy "Ada pertanyaan?" di akhir laporan.

// ─── Warna ───────────────────────────────────────────────────────────────────
const C = {
  navy:      '#0b1b3b',
  blue:      '#2563eb',
  blueSoft:  '#eef4ff',
  accent:    '#6cb4ff',
  text:      '#1f2a44',
  textSub:   '#3b4a6b',
  muted:     '#8a94a6',
  line:      '#cfd6e2',
  panel:     '#f6f8fc',
  border:    '#e3e8f0',
  white:     '#ffffff',
  success:   '#15803d',
  successBg: '#e8f7ee',
  warning:   '#b45309',
  warningBg: '#fff4e0',
  danger:    '#b91c1c',
  dangerBg:  '#fdecec',
  primary:   '#1d4ed8',
  primaryBg: '#eaf1ff',
};

const STATUS_MAP = {
  baik:   { label: 'BAIK',   color: C.success, bg: C.successBg },
  cukup:  { label: 'CUKUP',  color: C.primary, bg: C.primaryBg },
  kurang: { label: 'KURANG', color: C.warning, bg: C.warningBg },
  rusak:  { label: 'RUSAK',  color: C.danger,  bg: C.dangerBg  },
  na:     { label: 'N/A',    color: C.muted,   bg: '#eef1f5'   },
  tidak_diperiksa: { label: 'TIDAK DICEK', color: '#92400e', bg: '#fef3c7' },
};

const GRADE_MAP = {
  A: { color: C.success, desc: 'Sangat Baik', note: 'Kondisi prima, siap pakai. Tanpa temuan berarti; perawatan rutin saja.' },
  B: { color: C.primary, desc: 'Baik',        note: 'Kondisi baik dengan pemakaian wajar. Temuan ringan, tidak mendesak.' },
  C: { color: C.warning, desc: 'Cukup',       note: 'Layak pakai, namun ada beberapa bagian yang perlu perbaikan.' },
  D: { color: C.warning, desc: 'Kurang',      note: 'Banyak temuan; perlu perbaikan sebelum digunakan secara normal.' },
  E: { color: C.danger,  desc: 'Buruk',       note: 'Kondisi berat. Perlu perbaikan menyeluruh; pertimbangkan ulang pembelian.' },
};

const PM  = 48;
const PW  = 595.28;
const PH  = 841.89;
const CW  = PW - PM * 2;
const ATAS_HALAMAN = 70;   // awal konten di halaman 2 dst. (di bawah kepala kecil)
const BATAS_BAWAH  = PH - 66;

// ─── Huruf ───────────────────────────────────────────────────────────────────
// Inter (huruf website) bila tersedia di assets/fonts; jika tidak, Helvetica.
const FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts');
let F = { reg: 'Helvetica', semi: 'Helvetica-Bold', bold: 'Helvetica-Bold', xbold: 'Helvetica-Bold' };
function daftarFont(doc) {
  const pakai = (nama, berkas, cadangan) => {
    const p = path.join(FONT_DIR, berkas);
    if (!fs.existsSync(p)) return cadangan;
    try { doc.registerFont(nama, p); return nama; } catch (e) { return cadangan; }
  };
  return {
    reg:   pakai('AV-Regular',   'Inter-Regular.woff',   'Helvetica'),
    semi:  pakai('AV-SemiBold',  'Inter-SemiBold.woff',  'Helvetica-Bold'),
    bold:  pakai('AV-Bold',      'Inter-Bold.woff',      'Helvetica-Bold'),
    xbold: pakai('AV-ExtraBold', 'Inter-ExtraBold.woff', 'Helvetica-Bold'),
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const s      = (v) => (v === null || v === undefined || v === '') ? '-' : String(v);
const rupiah = (n) => (!n || Number(n) === 0) ? null : 'Rp ' + Number(n).toLocaleString('id-ID');
// Tanggal DD/MM/YYYY (permintaan 20 Nov 2026), lihat utils/tanggal.js
const { formatTanggal, formatTanggalJam } = require('./tanggal');
const tgl    = (d) => (d ? formatTanggal(d) : '-');
const tglJam = (d) => (d ? formatTanggalJam(d) : '-');
const parse  = (v, fb = []) => {
  if (v == null) return fb;
  if (typeof v === 'string') { try { return JSON.parse(v); } catch { return fb; } }
  if (typeof v === 'object') return v; // mysql2 sudah auto-parse kolom JSON jadi objek/array
  return fb;
};
// Kapitalisasi awal tiap kata (mis. "bebek" -> "Bebek", "manual kopling" -> "Manual Kopling")
const cap = (v) => String(v || '').split(/[\s_-]+/).filter(Boolean)
  .map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// Resolve image path from stored value like "/uploads/inspection_image-xxx.jpg"
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
function resolveImagePath(filePath) {
  if (!filePath) return null;
  // Strip leading /uploads/ or uploads/
  const clean = filePath.replace(/^\/?(uploads\/)/, '');
  const abs = path.join(UPLOADS_DIR, clean);
  return fs.existsSync(abs) ? abs : null;
}

function newPage(doc, y, need = 60) {
  // Jangan tambah halaman kalau halaman sekarang masih (nyaris) kosong,
  // supaya tidak muncul halaman blank saat satu section butuh > 1 halaman.
  if (y + need > BATAS_BAWAH && y > ATAS_HALAMAN + 10) { doc.addPage(); return ATAS_HALAMAN; }
  return y;
}

// Garis putus-putus (titik) seperti pemisah di email
function garisTitik(doc, x1, y, x2, warna = C.line) {
  doc.save()
     .moveTo(x1, y).lineTo(x2, y)
     .lineWidth(0.9).lineCap('round').dash(0.1, { space: 2.6 })
     .strokeColor(warna).stroke()
     .undash().restore();
}

// Judul bagian: huruf kapital biru renggang + garis titik sampai tepi kanan
function secHead(doc, y, title) {
  const t = title.toUpperCase();
  doc.font(F.bold).fontSize(8.5).fillColor(C.blue)
     .text(t, PM, y, { characterSpacing: 1.1, lineBreak: false });
  const w = doc.widthOfString(t, { characterSpacing: 1.1 });
  garisTitik(doc, PM + w + 10, y + 5, PM + CW);
  return y + 22;
}

// Pil teks (status) dengan teks di tengah secara vertikal
function pil(doc, x, y, w, h, teks, warna, latar, ukuran = 7) {
  doc.roundedRect(x, y, w, h, h / 2).fill(latar);
  doc.font(F.bold).fontSize(ukuran).fillColor(warna)
     .text(teks, x, y + h / 2 + ukuran * 0.36, { width: w, align: 'center', characterSpacing: 0.5, lineBreak: false, baseline: 'alphabetic' });
}

// Gambar dengan sudut membulat; clip SELALU dilepas lagi (perbaikan bug: dulu
// bila foto gagal dimuat, area clip tertinggal sehingga isi berikutnya di
// halaman itu tidak tercetak).
function gambarBulat(doc, imgPath, x, y, w, h, r, opsi) {
  doc.save();
  doc.roundedRect(x, y, w, h, r).clip();
  let ok = true;
  try { doc.image(imgPath, x, y, opsi); } catch (e) { ok = false; }
  doc.restore();
  if (!ok) {
    doc.roundedRect(x, y, w, h, r).fill('#eef1f5');
    doc.font(F.reg).fontSize(7.5).fillColor(C.muted)
       .text('Foto tidak dapat ditampilkan', x + 4, y + h / 2 - 4, { width: w - 8, align: 'center' });
  }
  return ok;
}

// ─── Logo AutoVision (vektor) ────────────────────────────────────────────────
// Simbol "Lensa Roda": kaca pembesar dengan lensa berbentuk roda.
// Didefinisikan pada kotak 64 unit, bentuk nyatanya 5..59 (54 unit).
function gambarSimbol(doc, x, y, ukuran, w) {
  const k = ukuran / 54;
  const X = (u) => x + (u - 5) * k;
  const Y = (u) => y + (u - 5) * k;
  doc.save();
  doc.lineWidth(6 * k).strokeColor(w.cincin).circle(X(26), Y(26), 18 * k).stroke();
  doc.lineCap('round').lineWidth(3.2 * k).strokeColor(w.jari)
     .moveTo(X(26), Y(26)).lineTo(X(26), Y(14))
     .moveTo(X(26), Y(26)).lineTo(X(36.4), Y(32))
     .moveTo(X(26), Y(26)).lineTo(X(15.6), Y(32))
     .stroke();
  doc.circle(X(26), Y(26), 4.2 * k).fill(w.jari);
  doc.lineCap('round').lineWidth(7.5 * k).strokeColor(w.gagang)
     .moveTo(X(40), Y(40)).lineTo(X(55), Y(55)).stroke();
  doc.restore();
}
const WARNA_LOGO = {
  terang: { cincin: C.navy, jari: C.blue,   gagang: C.navy, auto: C.navy, vision: C.blue },
  gelap:  { cincin: C.white, jari: C.accent, gagang: C.white, auto: C.white, vision: C.accent },
};
function ukuranLogo(tinggi) {
  const uk = tinggi * 40 / 54;
  return { uk, jarak: -0.03 * uk, celah: tinggi * 14 / 54 };
}
function lebarLogo(doc, tinggi) {
  const { uk, jarak, celah } = ukuranLogo(tinggi);
  doc.font(F.xbold).fontSize(uk);
  return tinggi + celah + doc.widthOfString('AutoVision', { characterSpacing: jarak });
}
// Logo lengkap: simbol + "Auto" + "Vision". Mengembalikan lebarnya.
function gambarLogo(doc, x, y, tinggi, varian = 'terang') {
  const w = WARNA_LOGO[varian];
  const { uk, jarak, celah } = ukuranLogo(tinggi);
  gambarSimbol(doc, x, y, tinggi, w);
  const baseline = y + tinggi / 2 + uk * 0.36;
  const xt = x + tinggi + celah;
  doc.font(F.xbold).fontSize(uk);
  const wAuto = doc.widthOfString('Auto', { characterSpacing: jarak }) + jarak;
  doc.fillColor(w.auto).text('Auto', xt, baseline, { characterSpacing: jarak, lineBreak: false, baseline: 'alphabetic' });
  doc.fillColor(w.vision).text('Vision', xt + wAuto, baseline, { characterSpacing: jarak, lineBreak: false, baseline: 'alphabetic' });
  return lebarLogo(doc, tinggi);
}

// Ikon garis kecil (24 unit) untuk blok kontak
function ikonTelepon(doc, x, y, ukuran, warna) {
  const k = ukuran / 24;
  doc.save().translate(x, y).scale(k);
  doc.lineWidth(1.8).lineCap('round').lineJoin('round').strokeColor(warna);
  doc.roundedRect(6.5, 2.5, 11, 19, 2.5).stroke();
  doc.moveTo(10.5, 18).lineTo(13.5, 18).stroke();
  doc.restore();
}
function ikonPesawat(doc, x, y, ukuran, warna) {
  const k = ukuran / 24;
  doc.save().translate(x, y).scale(k);
  doc.lineWidth(1.8).lineCap('round').lineJoin('round').strokeColor(warna);
  doc.path('M21.5 2.5 L10.5 13.5').stroke();
  doc.path('M21.5 2.5 L14.5 21.5 L10.5 13.5 L2.5 9.5 Z').stroke();
  doc.restore();
}

// ─── Kepala Halaman Pertama ──────────────────────────────────────────────────
function drawPageHeader(doc, ins, bk) {
  let y = 40;
  gambarLogo(doc, PM, y, 28, 'terang');
  doc.font(F.semi).fontSize(6.5).fillColor(C.muted)
     .text('NO. INSPEKSI', PM, y + 1, { width: CW, align: 'right', characterSpacing: 1, lineBreak: false });
  doc.font(F.bold).fontSize(11).fillColor(C.navy)
     .text(s(ins.inspection_number), PM, y + 12, { width: CW, align: 'right', lineBreak: false });

  y += 52;
  doc.font(F.bold).fontSize(17).fillColor(C.navy).text('Laporan Hasil Inspeksi Kendaraan', PM, y, { width: CW });
  y += 25;
  const merek = `${ins.brand || bk.brand_name || ''} ${ins.model || bk.model_name || ''}`.trim();
  const plat = ins.plate_number ? String(ins.plate_number).toUpperCase() : '';
  const kendaraan = [merek, plat].filter(Boolean).join(' · ');
  doc.font(F.reg).fontSize(9).fillColor(C.textSub)
     .text(`Dokumen resmi hasil pemeriksaan AutoVision${kendaraan ? ` untuk ${kendaraan}` : ''}. Dicetak ${tgl(new Date())}.`, PM, y, { width: CW });
  y += 22;
  garisTitik(doc, PM, y, PM + CW);
  y += 16;

  // Baris inspektor, seperti baris pengirim pada email
  doc.roundedRect(PM, y, 30, 30, 8).fill(C.navy);
  gambarSimbol(doc, PM + 7, y + 7, 16, WARNA_LOGO.gelap);
  doc.font(F.bold).fontSize(10.5).fillColor(C.navy)
     .text(s(bk.inspector_name), PM + 42, y + 2, { continued: true, lineBreak: false })
     .font(F.reg).fillColor(C.textSub).text('  (Inspektor AutoVision)', { lineBreak: false });
  doc.font(F.reg).fontSize(8.5).fillColor('#a3acbb')
     .text(`Selesai ${tglJam(ins.completed_at || ins.created_at)}`, PM + 42, y + 17, { lineBreak: false });

  const pw = 112, ph = 20, px = PM + CW - pw, py = y + 5;
  doc.roundedRect(px, py, pw, ph, ph / 2).fill(C.successBg);
  doc.circle(px + 13, py + ph / 2, 3).fill(C.success);
  doc.font(F.bold).fontSize(7).fillColor(C.success)
     .text('INSPEKSI SELESAI', px + 21, py + ph / 2 + 2.5, { characterSpacing: 0.6, lineBreak: false, baseline: 'alphabetic' });
  return y + 30 + 24;
}

// ─── Vehicle Info ─────────────────────────────────────────────────────────────
function drawVehicle(doc, ins, bk, y) {
  const sv = (x) => (x == null || String(x).trim() === '') ? '' : String(x).trim();
  const fuelL = { bensin: 'Bensin', diesel: 'Diesel', hybrid: 'Hybrid', listrik: 'Listrik (EV)', ev: 'Listrik (EV)', hidrogen: 'Hidrogen (FCEV)' };
  const ownerL = { pribadi: 'Pribadi', perusahaan: 'Perusahaan', dealer: 'Dealer', showroom: 'Showroom' };
  const odo = ins.odometer ? `${Number(ins.odometer).toLocaleString('id-ID')} ${ins.odometer_unit === 'mi' ? 'mi' : 'km'}` : '';
  const owner = [ownerL[String(ins.ownership).toLowerCase()] || cap(ins.ownership), ins.ownership_number ? `(Tangan ke-${ins.ownership_number})` : ''].filter(Boolean).join(' ');
  const service = [ins.last_service_date ? tgl(ins.last_service_date) : '', ins.last_service_km ? `${Number(ins.last_service_km).toLocaleString('id-ID')} km` : ''].filter(Boolean).join(' • ');

  const pairs = [
    ['Merek & Model', `${sv(ins.brand || bk.brand_name)} ${sv(ins.model || bk.model_name)}`.trim()],
    ['Tipe / Varian', sv(ins.variant)],
    ['Tahun Produksi', sv(ins.year)],
    ['Plat Nomor', ins.plate_number ? String(ins.plate_number).toUpperCase() : ''],
    ['Warna Eksterior', cap(ins.exterior_color)],
    ['Warna Interior', cap(ins.interior_color)],
    ['Bahan Interior', cap(ins.interior_material)],
    ['Kapasitas Mesin', ins.engine_size ? `${ins.engine_size} cc` : ''],
    ['Bahan Bakar', ins.fuel ? (fuelL[String(ins.fuel).toLowerCase()] || cap(ins.fuel)) : ''],
    ['Transmisi', cap(ins.transmission)],
    ['Odometer', odo],
    ['No. Rangka / VIN', sv(ins.chassis_number || ins.vin)],
    ['No. Mesin', sv(ins.engine_number)],
    ['Status Kepemilikan', owner],
    ['Pajak Berlaku s/d', ins.tax_valid_until ? tgl(ins.tax_valid_until) : ''],
    ['Servis Terakhir', service],
    ['Jenis Kendaraan', cap(ins.vehicle_type || bk.vehicle_type)],
    ['Paket Inspeksi', sv(bk.category_name)],
    ['Inspektor', sv(bk.inspector_name)],
    ['Waktu Selesai', tglJam(ins.completed_at || ins.created_at)],
    ['No. Booking', sv(bk.booking_number)],
  ].filter(([, v]) => v && String(v).trim());

  const cols = 2, cellW = CW / cols, rowH = 31;
  const nRows = Math.ceil(pairs.length / cols);
  const H = nRows * rowH + 12;
  y = newPage(doc, y, 30 + H);
  y = secHead(doc, y, 'Informasi Kendaraan');
  doc.roundedRect(PM, y, CW, H, 10).fill(C.panel);
  for (let r = 1; r < nRows; r++) garisTitik(doc, PM + 14, y + 6 + r * rowH, PM + CW - 14);
  pairs.forEach(([label, val], i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const cx = PM + col * cellW + 16;
    const cy = y + 12 + row * rowH;
    doc.font(F.semi).fontSize(6.5).fillColor(C.muted)
       .text(String(label).toUpperCase(), cx, cy, { width: cellW - 30, characterSpacing: 0.6, lineBreak: false });
    doc.font(F.semi).fontSize(9.5).fillColor(C.text)
       .text(String(val), cx, cy + 10, { width: cellW - 30, lineBreak: false, ellipsis: true, height: 13 });
  });
  return y + H + 22;
}

// ─── Konfigurasi Kendaraan ────────────────────────────────────────────────────
function drawConfig(doc, ins, y) {
  let cfg = ins.vehicle_config;
  if (typeof cfg === 'string') { try { cfg = JSON.parse(cfg); } catch { cfg = null; } }
  if (!cfg || typeof cfg !== 'object') return y;
  const L = {
    transmission: { manual: 'Manual', matic: 'Matic', otomatis: 'Otomatis', cvt: 'CVT', 'semi-otomatis': 'Semi-Otomatis', bebek: 'Bebek', kopling: 'Kopling Manual', trail: 'Trail', sport: 'Sport' },
    chassis: { monokok: 'Monokok', ladder: 'Ladder Frame' },
    origin: { jepang: 'Jepang/Asia', eropa: 'Eropa', lainnya: 'Lainnya' },
    powersteering: { hidraulik: 'Hidraulik', elektrik: 'Elektrik (EPS)', manual: 'Manual' },
    fuel: { bensin: 'Bensin', diesel: 'Diesel', hybrid: 'Hybrid', listrik: 'Listrik (EV)', hidrogen: 'Hidrogen (FCEV)' },
    drivetrain: { fwd: 'FWD (Depan)', rwd: 'RWD (Belakang)', awd: 'AWD/4WD' },
    throttle: { kabel: 'Tali Gas Konvensional', tbw: 'Throttle-by-Wire' },
    bodytype: { sedan: 'Sedan', suv: 'SUV', mpv: 'MPV/Van', lcgc: 'LCGC/City Car', komersial: 'Komersial', premium: 'Premium' },
    motortype: { matic: 'Matic', bebek: 'Bebek', trail: 'Trail', sport: 'Sport' },
    induction: { na: 'Naturally Aspirated', turbo: 'Turbo/Supercharger' },
  };
  const NAMES = { bodytype: 'Jenis Bodi', motortype: 'Tipe Motor', transmission: 'Transmisi', chassis: 'Jenis Sasis', origin: 'Asal Merek', powersteering: 'Power Steering', fuel: 'Bahan Bakar', induction: 'Induksi Mesin', drivetrain: 'Penggerak', throttle: 'Sistem Gas' };
  const keys = Object.keys(NAMES).filter(k => cfg[k]);
  if (keys.length === 0) return y;

  const per = 3, gap = 8, chH = 38;
  const rows = Math.ceil(keys.length / per);
  y = newPage(doc, y, 30 + rows * (chH + gap));
  y = secHead(doc, y, 'Konfigurasi Kendaraan');
  const cw = (CW - gap * (per - 1)) / per;
  keys.forEach((k, i) => {
    const col = i % per, row = Math.floor(i / per);
    const cx = PM + col * (cw + gap), cy = y + row * (chH + gap);
    doc.roundedRect(cx, cy, cw, chH, 8).fill(C.blueSoft);
    doc.font(F.semi).fontSize(6.5).fillColor(C.blue).text(NAMES[k].toUpperCase(), cx + 12, cy + 8, { width: cw - 20, characterSpacing: 0.6, lineBreak: false });
    doc.font(F.semi).fontSize(10).fillColor(C.navy).text(L[k]?.[cfg[k]] || cap(cfg[k]), cx + 12, cy + 19, { width: cw - 20, lineBreak: false });
  });
  return y + rows * (chH + gap) + 16;
}

// ─── Grade Summary ────────────────────────────────────────────────────────────
function drawGrades(doc, ins, bk, y) {
  y = newPage(doc, y, 112);
  y = secHead(doc, y, 'Skor Penilaian');
  const cats = [
    { label: 'KESELURUHAN', score: ins.overall_score,  main: true  },
    { label: 'EKSTERIOR',   score: ins.exterior_score, main: false },
    { label: bk?.vehicle_type === 'motor' ? 'INSTRUMEN' : 'INTERIOR', score: ins.interior_score, main: false },
    { label: 'MESIN',       score: ins.engine_score,   main: false },
    { label: 'KAKI-KAKI',   score: ins.kakikaki_score, main: false },
  ];
  const gap = 8, cw = (CW - gap * (cats.length - 1)) / cats.length, ch = 80;
  cats.forEach((cat, i) => {
    const cx = PM + i * (cw + gap), cy = y;
    const info = GRADE_MAP[cat.score] || { color: C.muted, desc: '-' };
    doc.roundedRect(cx, cy, cw, ch, 10).fill(cat.main ? C.navy : C.panel);
    doc.font(F.xbold).fontSize(cat.main ? 26 : 22).fillColor(cat.main ? C.white : info.color)
       .text(cat.score || '?', cx, cy + (cat.main ? 12 : 14), { width: cw, align: 'center', lineBreak: false });
    doc.font(F.semi).fontSize(6.5).fillColor(cat.main ? C.accent : C.muted)
       .text(cat.label, cx, cy + 50, { width: cw, align: 'center', characterSpacing: 0.8, lineBreak: false });
    doc.font(F.semi).fontSize(8.5).fillColor(cat.main ? '#c9d3e6' : info.color)
       .text(info.desc, cx, cy + 61, { width: cw, align: 'center', lineBreak: false });
  });
  return y + ch + 22;
}

// ─── Keterangan Skor (penjelasan arti Grade A-E) ─────────────────────────────
function drawGradeLegend(doc, y) {
  const rows = ['A','B','C','D','E'];
  y = newPage(doc, y, 46 + rows.length * 18);
  y = secHead(doc, y, 'Keterangan Skor Penilaian');
  doc.font(F.reg).fontSize(8).fillColor(C.textSub)
     .text('Skor dinilai per kategori pada skala A sampai E. Skor Keseluruhan merupakan rata-rata dari skor keempat kategori pemeriksaan (Eksterior, Interior, Mesin, dan Kaki-kaki).',
           PM, y, { width: CW, align: 'justify' });
  y += 26;
  rows.forEach((g) => {
    const info = GRADE_MAP[g];
    pil(doc, PM, y - 3, 22, 15, g, C.white, info.color, 8);
    doc.font(F.semi).fontSize(8.5).fillColor(C.navy)
       .text(info.desc, PM + 32, y, { width: 64, lineBreak: false });
    doc.font(F.reg).fontSize(8).fillColor(C.textSub)
       .text(info.note, PM + 100, y + 0.5, { width: CW - 100, lineBreak: false });
    y += 18;
  });
  return y + 14;
}

// ─── Keterangan Status Pemeriksaan (legenda BAIK/CUKUP/KURANG/RUSAK/N/A/TIDAK DICEK) ─────
function drawStatusLegend(doc, y) {
  const rows = [
    ['baik',   'Komponen berfungsi normal dan dalam kondisi baik. Tidak ditemukan masalah.'],
    ['cukup',  'Masih berfungsi baik, terdapat keausan atau cacat ringan yang wajar sesuai usia pakai.'],
    ['kurang', 'Masih berfungsi, namun terdapat kerusakan atau keausan yang disarankan segera diperbaiki.'],
    ['rusak',  'Tidak berfungsi sebagaimana mestinya atau rusak. Perlu perbaikan/penggantian.'],
    ['na',     'Tidak ada; komponen tidak terpasang pada unit ini.'],
    ['tidak_diperiksa', 'Komponen ada, tetapi tidak dapat diperiksa di lokasi. Alasannya tertulis pada catatan item.'],
  ];
  y = newPage(doc, y, 50 + rows.length * 18);
  y = secHead(doc, y, 'Keterangan Status Pemeriksaan');
  doc.font(F.reg).fontSize(8).fillColor(C.textSub)
     .text('Setiap item pada daftar pemeriksaan berikut diberi salah satu status di bawah ini.', PM, y, { width: CW });
  y += 18;
  rows.forEach(([key, desc]) => {
    const st = STATUS_MAP[key];
    const bw = 54;
    pil(doc, PM, y - 3, bw, 15, st.label, st.color, st.bg, 6.5);
    doc.font(F.reg).fontSize(8).fillColor(C.textSub)
       .text(desc, PM + bw + 12, y + 0.5, { width: CW - bw - 12, lineBreak: false });
    y += 18;
  });
  return y + 14;
}

// ─── Price Banner ─────────────────────────────────────────────────────────────
function drawPrice(doc, price, y) {
  const rp = rupiah(price);
  if (!rp) return y;
  y = newPage(doc, y, 62);
  doc.roundedRect(PM, y, CW, 54, 12).fill(C.navy);
  doc.font(F.bold).fontSize(7.5).fillColor(C.accent)
     .text('ESTIMASI HARGA JUAL KENDARAAN', PM, y + 11, { width: CW, align: 'center', characterSpacing: 1.6, lineBreak: false });
  doc.font(F.xbold).fontSize(19).fillColor(C.white).text(rp, PM, y + 23, { width: CW, align: 'center', lineBreak: false });
  return y + 54 + 20;
}

// ─── Penilaian Kesesuaian Harga ─────────────────────────────────────────────
// Rekomendasi harga (master harga pasar + penyesuaian hasil inspeksi) dibanding
// harga yang ditawarkan penjual. Lihat utils/rekomendasiHarga.js.
const VONIS_HARGA = {
  wajar:    { label: 'WAJAR',            color: C.success, bg: C.successBg, ket: 'Harga penawaran berada di dalam kisaran rekomendasi.' },
  di_atas:  { label: 'DI ATAS PASAR',    color: C.warning, bg: C.warningBg, ket: 'Harga penawaran lebih tinggi dari kisaran rekomendasi; dapat dijadikan bahan negosiasi.' },
  di_bawah: { label: 'DI BAWAH PASAR',   color: C.danger,  bg: C.dangerBg,  ket: 'Harga penawaran lebih rendah dari kisaran rekomendasi; periksa kembali kelengkapan dokumen dan riwayat kendaraan.' },
};
function drawKesesuaianHarga(doc, ins, bk, y) {
  const r = parse(ins.price_reco_detail, null);
  if (!r || typeof r !== 'object') return y;          // laporan lama tanpa rekomendasi
  const fmt = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
  const daftar = Array.isArray(r.penyesuaian) ? r.penyesuaian : [];
  y = newPage(doc, y, 120 + daftar.length * 16);
  y = secHead(doc, y, 'Penilaian Kesesuaian Harga');
  if (!r.ada) {
    doc.roundedRect(PM, y, CW, 34, 8).fill(C.panel);
    doc.font(F.reg).fontSize(9).fillColor(C.textSub)
       .text('Rekomendasi harga belum tersedia: ' + (r.alasan || '-'), PM + 14, y + 12, { width: CW - 28, lineBreak: false });
    return y + 34 + 20;
  }
  const hw = (CW - 10) / 2;
  doc.roundedRect(PM, y, hw, 58, 10).fill(C.blueSoft);
  doc.font(F.bold).fontSize(7).fillColor(C.blue).text('REKOMENDASI HARGA', PM + 14, y + 12, { characterSpacing: 1, lineBreak: false });
  doc.font(F.xbold).fontSize(12.5).fillColor(C.navy)
     .text(`${fmt(r.min)} – ${fmt(r.max)}`, PM + 14, y + 28, { width: hw - 28, lineBreak: false });
  const rx = PM + hw + 10;
  const harga = Number(bk?.asking_price) || 0;
  const v = nilaiKesesuaian(harga, r.min, r.max);
  doc.roundedRect(rx, y, hw, 58, 10).fill(C.panel);
  doc.font(F.bold).fontSize(7).fillColor(C.muted).text('HARGA PENAWARAN PENJUAL', rx + 14, y + 12, { characterSpacing: 1, lineBreak: false });
  doc.font(F.xbold).fontSize(12.5).fillColor(C.text)
     .text(harga ? fmt(harga) : 'Tidak diisi', rx + 14, y + 28, { width: hw - 120, lineBreak: false });
  if (v) pil(doc, rx + hw - 104, y + 26, 90, 16, VONIS_HARGA[v].label, VONIS_HARGA[v].color, VONIS_HARGA[v].bg);
  y += 58 + 10;
  if (v) {
    doc.font(F.reg).fontSize(8.5).fillColor(VONIS_HARGA[v].color).text(VONIS_HARGA[v].ket, PM, y, { width: CW });
    y = doc.y + 8;
  }
  // Rincian perhitungan
  doc.font(F.reg).fontSize(8.5).fillColor(C.textSub)
     .text(`Kisaran harga pasar: ${fmt(r.dasar_min)} – ${fmt(r.dasar_max)}${r.sumber ? ` (sumber: ${r.sumber})` : ''}`, PM, y, { width: CW });
  y = doc.y + 4;
  daftar.forEach((p) => {
    y = newPage(doc, y, 16);
    const nilai = p.persen != null ? `${p.persen}%` : `− ${fmt(Math.abs(p.nominal))}`;
    doc.font(F.reg).fontSize(8.5).fillColor(C.textSub).text(`• ${p.faktor}`, PM + 6, y, { width: CW - 130, lineBreak: false });
    doc.font(F.semi).fontSize(8.5).fillColor(C.text).text(nilai, PM + CW - 120, y, { width: 120, align: 'right', lineBreak: false });
    y += 14;
  });
  doc.font(F.reg).fontSize(7.5).fillColor(C.muted)
     .text('Rekomendasi bersifat acuan untuk negosiasi, bukan harga pasti.', PM, y + 4, { width: CW });
  return doc.y + 18;
}

// ─── Notes ────────────────────────────────────────────────────────────────────
function drawNotes(doc, ins, y) {
  y = newPage(doc, y, 100);
  y = secHead(doc, y, 'Catatan & Rekomendasi');
  const hw = (CW - 10) / 2;
  const noteT = ins.notes || 'Tidak ada catatan khusus dari inspektor.';
  const recT  = ins.recommendations || 'Kendaraan dalam kondisi prima.';
  doc.font(F.reg).fontSize(9.5);
  const nH = Math.max(60, doc.heightOfString(noteT, { width: hw - 28 }) + 36);
  const rH = Math.max(60, doc.heightOfString(recT,  { width: hw - 28 }) + 36);
  const tot = Math.max(nH, rH);
  doc.roundedRect(PM, y, hw, tot, 10).fill(C.blueSoft);
  doc.font(F.bold).fontSize(7).fillColor(C.blue).text('CATATAN INSPEKTOR', PM + 14, y + 12, { characterSpacing: 1, lineBreak: false });
  doc.font(F.reg).fontSize(9.5).fillColor(C.text).text(noteT, PM + 14, y + 26, { width: hw - 28 });
  const rx = PM + hw + 10;
  doc.roundedRect(rx, y, hw, tot, 10).fill(C.successBg);
  doc.font(F.bold).fontSize(7).fillColor(C.success).text('REKOMENDASI PERBAIKAN', rx + 14, y + 12, { characterSpacing: 1, lineBreak: false });
  doc.font(F.reg).fontSize(9.5).fillColor(C.text).text(recT, rx + 14, y + 26, { width: hw - 28 });
  return y + tot + 20;
}

// ─── Foto Keseluruhan Kendaraan ──────────────────────────────────────────────
function drawExteriorPhotos(doc, imagesField, y) {
  const photos = parse(imagesField, null);
  if (!photos || typeof photos !== 'object' || Array.isArray(photos)) return y;
  const sides = [
    ['front', 'Tampak Depan'], ['rear', 'Tampak Belakang'],
    ['left', 'Tampak Kiri'], ['right', 'Tampak Kanan'],
    ['perspective_fl', 'Perspektif Depan-Kiri'], ['perspective_br', 'Perspektif Belakang-Kanan'],
  ];
  const valid = sides.filter(([k]) => resolveImagePath(photos[k]));
  if (valid.length === 0) return y;

  const gap = 16;
  const cellW = (CW - gap) / 2;     // 2 kolom
  const cellH = cellW * 0.6;
  y = newPage(doc, y, 30 + Math.min(cellH * 2 + 20, 200));
  y = secHead(doc, y, 'Foto Keseluruhan Kendaraan');
  y += 2;

  valid.forEach(([k, label], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    if (col === 0 && row > 0) {
      y += cellH + 24;
      y = newPage(doc, y, cellH + 24); // pindah halaman bila baris tak muat
    }
    const cx = PM + col * (cellW + gap);
    gambarBulat(doc, resolveImagePath(photos[k]), cx, y, cellW, cellH, 10,
      { cover: [cellW, cellH], align: 'center', valign: 'center' });
    doc.font(F.semi).fontSize(8.5).fillColor(C.navy)
       .text(label, cx + 2, y + cellH + 6, { lineBreak: false });
  });

  return y + cellH + 28;
}

// ─── Estimasi Biaya Perbaikan ────────────────────────────────────────────────
function drawRepairItems(doc, repairField, y) {
  const items = parse(repairField, []);
  if (!Array.isArray(items) || items.length === 0) return y;
  const total = items.reduce((s, r) => s + (Number(r.cost) || 0), 0);
  const fmt = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

  y = newPage(doc, y, 50 + items.length * 22 + 40);
  y = secHead(doc, y, 'Estimasi Biaya Perbaikan');

  const col2 = PM + CW - 150;   // kolom biaya rata kanan
  doc.font(F.semi).fontSize(6.5).fillColor(C.muted);
  doc.text('PART YANG PERLU DIPERBAIKI', PM, y, { characterSpacing: 0.8, lineBreak: false });
  doc.text('ESTIMASI BIAYA', col2, y, { width: 150, align: 'right', characterSpacing: 0.8, lineBreak: false });
  y += 14;

  items.forEach((r, i) => {
    y = newPage(doc, y, 22);
    if (i > 0) garisTitik(doc, PM, y - 4, PM + CW);
    doc.font(F.reg).fontSize(9.5).fillColor(C.text)
       .text(String(r.part || '-'), PM, y + 2, { width: CW - 160, lineBreak: false });
    doc.font(F.semi).fontSize(9.5).fillColor(C.text)
       .text(fmt(Number(r.cost) || 0), col2, y + 2, { width: 150, align: 'right', lineBreak: false });
    y += 22;
  });

  // Total
  y = newPage(doc, y, 34);
  doc.roundedRect(PM, y, CW, 30, 8).fill(C.panel);
  doc.font(F.bold).fontSize(8).fillColor(C.navy)
     .text('TOTAL ESTIMASI', PM + 14, y + 11, { characterSpacing: 1, lineBreak: false });
  doc.font(F.xbold).fontSize(12).fillColor(C.blue)
     .text(fmt(total), col2 - 14, y + 8.5, { width: 150, align: 'right', lineBreak: false });
  return y + 30 + 20;
}

// ─── Diagram Kondisi Bodi ────────────────────────────────────────────────────
function drawDamage(doc, bodyDiagram, y, isMotor, diagramImages) {
  const pts = parse(bodyDiagram, []);
  const VIEWS = ['atas', 'depan', 'belakang', 'kiri', 'kanan'];
  // Hanya gambar LANGSUNG per-tampak yang menentukan tampak mana yang tampil;
  // _fallback (tampak atas / diagram umum) tidak memaksa tampak baru muncul.
  const hasImg = diagramImages && VIEWS.some(v => diagramImages[v]);
  if (pts.length === 0 && !hasImg) return y;

  const STATUS_PDF = {
    normal:   { hex: C.success, label: 'Normal' },
    scratch:  { hex: '#3b82f6', label: 'Baret' },
    dent:     { hex: C.warning, label: 'Penyok' },
    repaint:  { hex: '#8b5cf6', label: 'Cat Ulang' },
    rust:     { hex: '#f97316', label: 'Karat' },
    crack:    { hex: '#ec4899', label: 'Retak' },
    filler:   { hex: '#14b8a6', label: 'Dempul' },
    accident: { hex: C.danger,  label: 'Bekas Tabrakan' },
  };
  const VIEW_LABEL = { atas: 'Atas', depan: 'Depan', belakang: 'Belakang', kiri: 'Kiri', kanan: 'Kanan' };

  const order = ['atas', 'depan', 'belakang', 'kiri', 'kanan'];
  const shown = order.filter(v =>
    pts.some(p => (p.view || 'atas') === v) || (diagramImages && diagramImages[v])
  );
  const views = shown.length ? shown : ['atas'];
  const ordered = [];
  views.forEach(v => pts.forEach(p => { if ((p.view || 'atas') === v) ordered.push({ ...p, _view: v }); }));

  const boxW = Math.min(CW, 340);
  const boxH = boxW / 2;

  // Judul ikut pindah halaman bersama tampak pertama (tidak tertinggal sendiri)
  y = newPage(doc, y, 26 + boxH + 34);
  y = secHead(doc, y, `Diagram Kondisi Bodi (${pts.length} titik)`);
  y += 4;

  const boxX = PM + (CW - boxW) / 2;
  let gi = 0;

  views.forEach(view => {
    const vpts = pts.filter(p => (p.view || 'atas') === view);
    y = newPage(doc, y, boxH + 34);
    doc.font(F.bold).fontSize(7.5).fillColor(C.blue)
       .text(`TAMPAK ${(VIEW_LABEL[view] || view).toUpperCase()}`, boxX, y, { width: boxW, align: 'center', characterSpacing: 1, lineBreak: false });
    const gy = y + 14;

    // Sama seperti web: pakai gambar tampak ini; kalau tidak ada, jatuh ke
    // gambar tampak atas / diagram umum (_fallback); terakhir outline bawaan.
    const imgSrc = diagramImages ? (diagramImages[view] || diagramImages._fallback) : '';
    const img = resolveImagePath(imgSrc);
    if (img) {
      try {
        doc.roundedRect(boxX, gy, boxW, boxH, 10).fill(C.panel);
        doc.image(img, boxX + 2, gy + 2, { fit: [boxW - 4, boxH - 4], align: 'center', valign: 'center' });
      } catch (e) {
        console.error(`[PDF diagram] gagal memuat gambar tampak ${view} (${imgSrc}): ${e.message}. Pastikan file JPG/PNG.`);
        drawBodyOutline(doc, boxX, gy, boxW, boxH, isMotor);
      }
    } else {
      if (imgSrc) {
        console.error(`[PDF diagram] file tidak ditemukan di disk untuk tampak ${view}: ${imgSrc}`);
      }
      drawBodyOutline(doc, boxX, gy, boxW, boxH, isMotor);
    }

    vpts.forEach(p => {
      gi += 1;
      const px = boxX + (Number(p.x) / 100) * boxW;
      const py = gy + (Number(p.y) / 100) * boxH;
      const st = STATUS_PDF[p.status] || STATUS_PDF.dent;
      doc.circle(px, py, 8).lineWidth(1.5).fillAndStroke(st.hex, '#ffffff');
      doc.font(F.bold).fontSize(8.5).fillColor('#ffffff')
         .text(String(gi), px - 8, py + 3, { width: 16, align: 'center', lineBreak: false, baseline: 'alphabetic' });
    });
    y = gy + boxH + 18;
  });

  ordered.forEach((p, i) => {
    const st = STATUS_PDF[p.status] || STATUS_PDF.dent;
    const teks = `[${VIEW_LABEL[p._view] || p._view}] ${p.note || '-'}`;
    const bw = 70, xT = PM + 24 + bw + 10, wT = CW - (xT - PM);
    doc.font(F.reg).fontSize(9);
    const hT = Math.max(16, doc.heightOfString(teks, { width: wT }) + 4);
    y = newPage(doc, y, hT + 4);
    doc.circle(PM + 8, y + 7, 8).fill(st.hex);
    doc.font(F.bold).fontSize(8).fillColor('#ffffff')
       .text(String(i + 1), PM, y + 10, { width: 16, align: 'center', lineBreak: false, baseline: 'alphabetic' });
    pil(doc, PM + 24, y, bw, 14, st.label.toUpperCase(), '#ffffff', st.hex, 6.5);
    doc.font(F.reg).fontSize(9).fillColor(C.text).text(teks, xT, y + 1.5, { width: wT });
    y += hT + 4;
  });
  return y + 12;
}

function drawBodyOutline(doc, bx, by, bw, bh, isMotor) {
  doc.roundedRect(bx, by, bw, bh, 10).fill(C.panel);
  doc.save();
  doc.translate(bx, by).scale(bw / 400);
  if (isMotor) {
    [100, 300].forEach((cx) => {
      doc.circle(cx, 130, 28).lineWidth(3).fillAndStroke('#ffffff', '#94a3b8');
      doc.circle(cx, 130, 10).lineWidth(2).stroke('#94a3b8');
    });
    doc.path('M100,130 L140,80 L280,80 L300,130 M140,80 L180,120 L270,120 L280,80 L240,50 L160,50 Z').lineWidth(3).stroke('#94a3b8');
    doc.path('M170,50 Q210,42 250,50 L260,65 L160,65 Z').lineWidth(2).fillAndStroke('#ffffff', '#94a3b8');
    doc.path('M140,80 L130,40 L110,40 M130,40 L150,38').lineWidth(3).stroke('#94a3b8');
    doc.path('M220,125 L320,115').lineWidth(3).stroke('#94a3b8');
    doc.path('M140,80 C150,55 180,45 200,50 L195,80 Z').lineWidth(2).fillAndStroke('#ffffff', '#94a3b8');
  } else {
    doc.path('M50,100 Q50,40 100,30 L300,30 Q350,40 350,100 Q350,160 300,170 L100,170 Q50,160 50,100').lineWidth(2).fillAndStroke('#ffffff', '#94a3b8');
    doc.lineWidth(2).strokeColor('#e2e8f0');
    doc.roundedRect(90, 45, 220, 110, 20).stroke();
    doc.moveTo(120, 30).lineTo(120, 170).stroke();
    doc.moveTo(280, 30).lineTo(280, 170).stroke();
    [[60,60],[60,120],[310,60],[310,120]].forEach(([rx, ry]) => {
      doc.roundedRect(rx, ry, 30, 20, 5).fillAndStroke('#f8fafc', '#e2e8f0');
    });
  }
  doc.restore();
}

// ─── Checklist with Photos ────────────────────────────────────────────────────
const IMG_SIZE = 72;   // photo thumbnail size in PDF
const IMG_GAP  = 6;
const CARD_PAD = 12;
const NOTE_W   = CW - CARD_PAD * 2 - 4;

function fotoItem(item) {
  return (item.images || []).slice(0, 6).map((im) => {
    const url = typeof im === 'string' ? im : (im && im.url);
    const caption = typeof im === 'string' ? '' : ((im && im.caption) || '');
    return { path: resolveImagePath(url), caption: caption ? String(caption) : '' };
  }).filter((x) => x.path);
}

// Tinggi satu kartu item checklist (dipakai juga untuk menjaga judul section
// tetap satu halaman dengan kartu pertamanya).
function tinggiKartu(doc, item) {
  const photoList = fotoItem(item);
  const capRowH  = photoList.some((p) => p.caption && p.caption.trim().length > 0) ? 14 : 0;
  const hasNote  = item.note && item.note.trim().length > 0;
  const hasVideo = item.video && String(item.video).trim().length > 0;
  doc.font(F.reg).fontSize(9);
  const noteH    = hasNote ? doc.heightOfString(item.note, { width: NOTE_W }) + 2 : 0;
  const photoRowH = photoList.length > 0 ? IMG_SIZE + 14 + capRowH : 0;
  return CARD_PAD + 16 + (hasNote ? 6 + noteH : 0) + (hasVideo ? 16 : 0) + (photoRowH > 0 ? 10 + photoRowH : 0) + CARD_PAD;
}

function drawChecklist(doc, items, title, y) {
  if (!items || items.length === 0) return y;
  // Judul section + kartu pertama harus muat di halaman yang sama; tanpa ini
  // judul bisa tertinggal sendirian di bawah halaman.
  y = newPage(doc, y, 28 + tinggiKartu(doc, items[0]) + 6);
  y = secHead(doc, y, title);

  items.forEach((item) => {
    const info = STATUS_MAP[item.status] || { label: s(item.status).toUpperCase(), color: C.muted, bg: '#eef1f5' };
    const photoList = fotoItem(item);
    const anyCaption = photoList.some((p) => p.caption && p.caption.trim().length > 0);
    const hasNote    = item.note && item.note.trim().length > 0;
    const hasVideo   = item.video && String(item.video).trim().length > 0;
    const cardH = tinggiKartu(doc, item);

    y = newPage(doc, y, cardH + 8);

    doc.roundedRect(PM, y, CW, cardH, 10).fill(C.panel);
    let cy = y + CARD_PAD;

    // --- Nama item + status ---
    doc.font(F.semi).fontSize(10).fillColor(C.navy)
       .text(s(item.label), PM + CARD_PAD, cy + 1, { width: CW - 110, lineBreak: false });
    const bw = 58, bh = 16;
    pil(doc, PM + CW - CARD_PAD - bw, cy - 1, bw, bh, info.label, info.color, info.bg, 6.5);
    cy += 16;

    // --- Catatan ---
    if (hasNote) {
      cy += 6;
      doc.font(F.reg).fontSize(9).fillColor(C.textSub).text(item.note, PM + CARD_PAD, cy, { width: NOTE_W });
      doc.font(F.reg).fontSize(9);
      cy += doc.heightOfString(item.note, { width: NOTE_W }) + 2;
    }

    // --- Indikator video (PDF tidak dapat memutar video) ---
    if (hasVideo) {
      cy += 4;
      doc.font(F.semi).fontSize(8).fillColor(C.blue)
         .text('Video terlampir — dapat dilihat pada laporan online.', PM + CARD_PAD, cy, { width: NOTE_W, lineBreak: false });
      cy += 12;
    }

    // --- Foto ---
    if (photoList.length > 0) {
      cy += 10;
      doc.font(F.semi).fontSize(6.5).fillColor(C.muted)
         .text(`FOTO DOKUMENTASI (${photoList.length})`, PM + CARD_PAD, cy, { characterSpacing: 0.8, lineBreak: false });
      cy += 14;

      photoList.forEach((ph, idx) => {
        const ix = PM + CARD_PAD + idx * (IMG_SIZE + IMG_GAP);
        if (ix + IMG_SIZE > PM + CW - 8) return; // jangan melewati lebar konten
        gambarBulat(doc, ph.path, ix, cy, IMG_SIZE, IMG_SIZE, 6,
          { width: IMG_SIZE, height: IMG_SIZE, cover: [IMG_SIZE, IMG_SIZE] });
        // (#9) Keterangan foto di bawah gambar
        if (anyCaption && ph.caption) {
          doc.font(F.reg).fontSize(7).fillColor(C.textSub)
             .text(ph.caption, ix, cy + IMG_SIZE + 3, { width: IMG_SIZE, align: 'center', lineBreak: false, ellipsis: true });
        }
      });
    }

    y += cardH + 8;
  });

  return y + 8;
}

// ─── Signature ────────────────────────────────────────────────────────────────
function drawSignature(doc, ins, bk, y) {
  y = newPage(doc, y, 74);
  y += 6;
  garisTitik(doc, PM, y, PM + CW);
  y += 18;
  const cols = [
    { label: 'Inspektor',       val: s(bk.inspector_name) },
    { label: 'Tanggal Selesai', val: tgl(ins.completed_at) },
    { label: 'No. Laporan',     val: s(ins.inspection_number) },
  ];
  const sw = CW / 3;
  cols.forEach((col, i) => {
    const sx = PM + sw * i;
    doc.font(F.semi).fontSize(6.5).fillColor(C.muted).text(col.label.toUpperCase(), sx, y, { width: sw, align: 'center', characterSpacing: 0.8, lineBreak: false });
    doc.font(F.semi).fontSize(10).fillColor(C.navy).text(col.val, sx, y + 12, { width: sw, align: 'center', lineBreak: false });
    garisTitik(doc, sx + 26, y + 32, sx + sw - 26);
  });
  return y + 50;
}

// ─── Blok kontak (senada kaki email) ─────────────────────────────────────────
function drawKontak(doc, y) {
  const H = 158;
  y = newPage(doc, y, H + 8);
  y += 4;
  doc.roundedRect(PM, y, CW, H, 14).fill(C.navy);
  let cy = y + 24;
  doc.font(F.xbold).fontSize(15).fillColor(C.accent)
     .text('ADA PERTANYAAN?', PM, cy, { width: CW, align: 'center', characterSpacing: 2.6, lineBreak: false });
  cy += 24;
  doc.font(F.bold).fontSize(11.5).fillColor(C.white)
     .text('Hubungi customer service kami', PM, cy, { width: CW, align: 'center', lineBreak: false });
  cy += 19;
  doc.font(F.reg).fontSize(8.5).fillColor('#c9d3e6')
     .text(`Kami siap membantu melalui WhatsApp atau email pada hari ${KONTAK.jam}.`, PM + 50, cy, { width: CW - 100, align: 'center' });
  cy += 26;

  // Baris kontak: ikon + teks, dipusatkan
  const ik = 11, gapIkon = 5, gapAntar = 28, sp = 0.6;
  const t1 = KONTAK.whatsapp, t2 = KONTAK.email.toUpperCase();
  doc.font(F.bold).fontSize(8.5);
  const w1 = ik + gapIkon + doc.widthOfString(t1, { characterSpacing: sp });
  const w2 = ik + gapIkon + doc.widthOfString(t2, { characterSpacing: sp });
  let cx = PM + (CW - (w1 + gapAntar + w2)) / 2;
  ikonTelepon(doc, cx, cy - 1, ik, C.accent);
  doc.font(F.bold).fontSize(8.5).fillColor(C.accent)
     .text(t1, cx + ik + gapIkon, cy + 7.5, { characterSpacing: sp, lineBreak: false, baseline: 'alphabetic' });
  doc.link(cx, cy - 3, w1, 16, KONTAK.waLink);
  cx += w1 + gapAntar;
  ikonPesawat(doc, cx, cy - 1, ik, C.accent);
  doc.font(F.bold).fontSize(8.5).fillColor(C.accent)
     .text(t2, cx + ik + gapIkon, cy + 7.5, { characterSpacing: sp, lineBreak: false, baseline: 'alphabetic' });
  doc.link(cx, cy - 3, w2, 16, `mailto:${KONTAK.email}`);
  cy += 24;

  const tl = 15, wl = lebarLogo(doc, tl);
  gambarLogo(doc, PM + (CW - wl) / 2, cy, tl, 'gelap');
  return y + H + 12;
}

// ─── Kepala kecil (halaman 2 dst.) & kaki halaman ────────────────────────────
function drawFooters(doc, verifyRef) {
  const _verifyRef = verifyRef || { no: '-', printed: '-' };
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    if (i > 0) {
      gambarLogo(doc, PM, 26, 15, 'terang');
      doc.font(F.reg).fontSize(7.5).fillColor(C.muted)
         .text(`Laporan Inspeksi ${s(_verifyRef.no)}`, PM, 36.5, { width: CW, align: 'right', lineBreak: false, baseline: 'alphabetic' });
      garisTitik(doc, PM, 52, PM + CW);
    }
    const fy = PH - 42;
    garisTitik(doc, PM, fy, PM + CW);
    doc.font(F.reg).fontSize(7.5).fillColor(C.muted)
       .text('Dokumen resmi AutoVision. Dilarang mengubah isi laporan ini.', PM, fy + 9, { width: CW * 0.7, lineBreak: false });
    doc.font(F.semi).fontSize(7.5).fillColor(C.textSub)
       .text(`Halaman ${i + 1} dari ${range.count}`, PM, fy + 9, { width: CW, align: 'right', lineBreak: false });
    // Referensi verifikasi (no. laporan + waktu cetak) — di baris kedua footer
    doc.font(F.reg).fontSize(7).fillColor(C.muted)
       .text(`Ref: ${s(_verifyRef.no)}  •  Dicetak ${_verifyRef.printed}`, PM, fy + 20, { width: CW, align: 'left', lineBreak: false });
  }
}

// ─── Fitur 2: VIN ─────────────────────────────────────────────────────────────
function drawVin(doc, ins, y) {
  if (!ins.vin) return y;
  y = newPage(doc, y, 58);
  const H = 42;
  doc.roundedRect(PM, y, CW, H, 10).fill(C.panel);
  doc.font(F.semi).fontSize(6.5).fillColor(C.muted)
     .text('NOMOR IDENTIFIKASI KENDARAAN (VIN)', PM + 16, y + 9, { characterSpacing: 0.8, lineBreak: false });
  doc.font(F.bold).fontSize(12).fillColor(C.navy)
     .text(s(ins.vin), PM + 16, y + 20, { characterSpacing: 0.6, lineBreak: false });
  if (ins.vin_manufacturer) {
    doc.font(F.reg).fontSize(9).fillColor(C.textSub)
       .text(`Manufaktur (WMI): ${ins.vin_manufacturer}`, PM + 16, y + 22, { width: CW - 32, align: 'right', lineBreak: false });
  }
  return y + H + 18;
}

// ─── Verifikasi Dokumen (Samsat) ──────────────────────────────────────────────
const SAMSAT_PDF = {
  valid:        { label: 'DOKUMEN VALID (ASLI)', hex: C.success, bg: C.successBg },
  tidak_valid:  { label: 'TIDAK VALID / BODONG', hex: C.danger,  bg: C.dangerBg },
  belum_dicek:  { label: 'BELUM DICEK',          hex: C.muted,   bg: '#eef1f5' },
};
function drawSamsat(doc, ins, y) {
  const status = ins.samsat_status || 'belum_dicek';
  const shot = resolveImagePath(ins.samsat_screenshot);
  if (status === 'belum_dicek' && !shot) return y;

  const st = SAMSAT_PDF[status] || SAMSAT_PDF.belum_dicek;
  y = newPage(doc, y, 72);
  y = secHead(doc, y, 'Verifikasi Dokumen (Samsat)');

  // Baris status
  doc.roundedRect(PM, y, CW, 34, 10).fill(C.panel);
  doc.font(F.reg).fontSize(9.5).fillColor(C.textSub)
     .text('Status keaslian plat & surat kendaraan:', PM + 16, y + 17 + 3.4, { lineBreak: false, baseline: 'alphabetic' });
  const bw = 150;
  pil(doc, PM + CW - bw - 10, y + 8, bw, 18, st.label, st.hex, st.bg, 7);
  y += 34 + 8;

  // Screenshot bukti -> HALAMAN SENDIRI, PORTRAIT, tampil besar
  // (screenshot difoto dari HP -> orientasi portrait, jangan diperkecil landscape)
  if (shot) {
    doc.addPage();
    let py = ATAS_HALAMAN;
    py = secHead(doc, py, 'Bukti Screenshot Samsat');
    py += 4;
    try {
      const availH = BATAS_BAWAH - py;
      doc.image(shot, PM, py, { fit: [CW, availH], align: 'center', valign: 'top' });
    } catch (e) { /* abaikan bila gagal dimuat */ }
    return PH; // konten berikutnya (jika ada) mulai di halaman baru
  }
  return y + 14;
}

// ─── Fitur 1: Body Damage Mapping ─────────────────────────────────────────────
const PANEL_STATUS = {
  normal:   { label: 'Normal',   color: C.success },
  scratch:  { label: 'Baret',    color: C.primary },
  dent:     { label: 'Penyok',   color: C.warning },
  repaint:  { label: 'Cat Ulang', color: '#7c3aed' },
  rust:     { label: 'Karat',    color: '#f97316' },
  crack:    { label: 'Retak',    color: '#ec4899' },
  filler:   { label: 'Dempul',   color: '#14b8a6' },
  accident: { label: 'Bekas Tabrakan', color: C.danger },
};
function drawBodyPanels(doc, panelsField, y) {
  const panels = parse(panelsField, []);
  if (!Array.isArray(panels) || panels.length === 0) return y;
  const issues = panels.filter((p) => p.status && p.status !== 'normal');

  y = newPage(doc, y, 64);
  y = secHead(doc, y, `Pemetaan Kondisi Body (${issues.length} bagian bermasalah)`);

  if (issues.length === 0) {
    doc.roundedRect(PM, y, CW, 32, 10).fill(C.successBg);
    doc.font(F.semi).fontSize(9.5).fillColor(C.success)
       .text('Seluruh panel body dalam kondisi NORMAL.', PM + 16, y + 16 + 3.4, { width: CW - 32, lineBreak: false, baseline: 'alphabetic' });
    return y + 32 + 18;
  }

  const rowH = 26;
  issues.forEach((p, i) => {
    const info = PANEL_STATUS[p.status] || { label: String(p.status).toUpperCase(), color: C.muted };
    y = newPage(doc, y, rowH + 2);
    doc.roundedRect(PM, y, CW, rowH - 2, 8).fill(C.panel);
    doc.font(F.semi).fontSize(9.5).fillColor(C.navy)
       .text(s(p.label || p.panel), PM + 14, y + (rowH - 2) / 2 + 3.4, { width: CW - 130, lineBreak: false, baseline: 'alphabetic' });
    const bw = 88;
    pil(doc, PM + CW - bw - 10, y + 4, bw, rowH - 10, info.label.toUpperCase(), '#ffffff', info.color, 6.5);
    y += rowH;
  });
  return y + 14;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
function generateInspectionPDF(inspection, booking, diagramImages) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 0, bottom: 0, left: PM, right: PM },
        bufferPages: true,
        info: {
          Title:   `Laporan Inspeksi ${inspection.inspection_number || ''}`,
          Author:  'AutoVision',
          Subject: 'Laporan Hasil Inspeksi Kendaraan',
        },
      });
      F = daftarFont(doc);

      const chunks = [];
      doc.on('data',  (c) => chunks.push(c));
      doc.on('end',   ()  => resolve(Buffer.concat(chunks)));
      doc.on('error', (e) => reject(e));

      const exterior = parse(inspection.exterior_checklist, []);
      const interior = parse(inspection.interior_checklist, []);
      const engine   = parse(inspection.engine_checklist,   []);
      const kakikaki = parse(inspection.kakikaki_checklist, []);

      const interiorTitle = booking?.vehicle_type === 'motor'
        ? 'Pemeriksaan Instrumen & Kemudi'
        : 'Pemeriksaan Interior';

      let y = drawPageHeader(doc, inspection, booking);
      y = drawVehicle(doc, inspection, booking, y);
      y = drawConfig(doc, inspection, y);
      y = drawVin(doc, inspection, y);
      y = drawSamsat(doc, inspection, y);
      y = drawExteriorPhotos(doc, inspection.images, y);
      y = drawGrades(doc, inspection, booking, y);
      y = drawGradeLegend(doc, y);
      y = drawPrice(doc, inspection.estimated_price, y);
      y = drawKesesuaianHarga(doc, inspection, booking, y);
      y = drawNotes(doc, inspection, y);
      y = drawDamage(doc, inspection.body_diagram, y, booking.vehicle_type === 'motor', diagramImages);
      y = drawBodyPanels(doc, inspection.body_panels, y);
      y = drawRepairItems(doc, inspection.repair_items, y);

      // Legenda status dicetak sekali sebelum seluruh daftar pemeriksaan.
      if (exterior.length + interior.length + engine.length + kakikaki.length > 0) {
        y = drawStatusLegend(doc, y);
      }
      if (exterior.length > 0) y = drawChecklist(doc, exterior, 'Pemeriksaan Eksterior', y);
      if (interior.length > 0) y = drawChecklist(doc, interior, interiorTitle, y);
      if (engine.length   > 0) y = drawChecklist(doc, engine,   'Pemeriksaan Mesin', y);
      if (kakikaki.length > 0) y = drawChecklist(doc, kakikaki, 'Pemeriksaan Kaki-kaki', y);

      y = drawSignature(doc, inspection, booking, y);
      drawKontak(doc, y);
      drawFooters(doc, { no: inspection.inspection_number || '-', printed: tglJam(new Date()) });
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateInspectionPDF };
