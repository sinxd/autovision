const PDFDocument = require('pdfkit');
const path = require('path');
const fs   = require('fs');

// ─── Constants ───────────────────────────────────────────────────────────────
const C = {
  primary:   '#1d4ed8',
  primaryBg: '#eff6ff',
  success:   '#15803d',
  successBg: '#f0fdf4',
  warning:   '#b45309',
  warningBg: '#fffbeb',
  danger:    '#b91c1c',
  dangerBg:  '#fef2f2',
  muted:     '#64748b',
  light:     '#f8fafc',
  border:    '#e2e8f0',
  text:      '#0f172a',
  textSub:   '#475569',
  white:     '#ffffff',
  dark:      '#1e3a5f',
};

const STATUS_MAP = {
  baik:   { label: 'BAIK',   color: C.success, bg: C.successBg },
  cukup:  { label: 'CUKUP',  color: C.primary, bg: C.primaryBg },
  kurang: { label: 'KURANG', color: C.warning,  bg: C.warningBg },
  rusak:  { label: 'RUSAK',  color: C.danger,   bg: C.dangerBg  },
  na:     { label: 'N/A',    color: C.muted,    bg: C.light     },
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

// ─── Helpers ─────────────────────────────────────────────────────────────────
const s      = (v) => (v === null || v === undefined || v === '') ? '-' : String(v);
const rupiah = (n) => (!n || Number(n) === 0) ? null : 'Rp ' + Number(n).toLocaleString('id-ID');
const tgl    = (d) => {
  if (!d) return '-';
  try { const dt = new Date(d); return isNaN(dt) ? String(d) : dt.toLocaleDateString('id-ID', { day:'2-digit', month:'long', year:'numeric' }); }
  catch { return String(d); }
};
const tglJam = (d) => {
  if (!d) return '-';
  try {
    const dt = new Date(d);
    if (isNaN(dt)) return String(d);
    const tanggal = dt.toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' });
    const jam = dt.toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' });
    return `${tanggal}, ${jam}`;
  } catch { return String(d); }
};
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
  if (y + need > PH - 65 && y > PM + 20) { doc.addPage(); return PM + 10; }
  return y;
}
function secHead(doc, y, title) {
  doc.rect(PM, y, 4, 16).fill(C.primary);
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.text)
     .text(title.toUpperCase(), PM + 12, y + 2, { characterSpacing: 0.5 });
  return y + 28;
}

// ─── Page Header ─────────────────────────────────────────────────────────────
function drawPageHeader(doc, inspection, booking) {
  const H = 128;
  doc.rect(0, 0, PW, H).fill(C.dark);
  // aksen gradasi tipis di bawah header
  doc.rect(0, H, PW, 4).fill(C.primary);
  doc.rect(0, H, PW / 2, 4).fill('#38bdf8');
  doc.font('Helvetica-Bold').fontSize(21).fillColor('#ffffff').text('AutoVision', PM, 27);
  doc.font('Helvetica').fontSize(9.5).fillColor('#93c5fd')
     .text('LAPORAN HASIL INSPEKSI KENDARAAN', PM, 55, { characterSpacing: 1.2 });
  const bw = 155, bh = 34, bx = PW - PM - bw;
  doc.roundedRect(bx, 24, bw, bh, 5).fill('rgba(255,255,255,0.1)');
  doc.font('Helvetica').fontSize(8.5).fillColor('#bfdbfe').text('NO. INSPEKSI', bx, 28, { width: bw, align: 'center', characterSpacing: 0.5 });
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#ffffff').text(s(inspection.inspection_number), bx, 41, { width: bw, align: 'center' });
  doc.circle(PM + 5, 95, 5).fill('#22c55e');
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#22c55e').text('INSPEKSI SELESAI', PM + 16, 90, { characterSpacing: 0.5 });
  doc.font('Helvetica').fontSize(9).fillColor('#93c5fd').text(`Dicetak: ${tgl(new Date())}`, PM, 90, { width: CW, align: 'right' });
  return H + 4;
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
    ['Tahun Produksi', sv(ins.year || bk.car_year)],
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

  const cols = 2, cellW = CW / cols, rowH = 30;
  const nRows = Math.ceil(pairs.length / cols);
  const H = nRows * rowH + 16;
  y = newPage(doc, y, 30 + H);
  y = secHead(doc, y, 'Informasi Kendaraan');
  doc.roundedRect(PM, y, CW, H, 8).fillAndStroke(C.light, C.border);
  doc.moveTo(PM + cellW, y + 10).lineTo(PM + cellW, y + H - 10).strokeColor(C.border).lineWidth(0.5).stroke();
  pairs.forEach(([label, val], i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const cx = PM + col * cellW + 14;
    const cy = y + 12 + row * rowH;
    if (col === 0 && row > 0) {
      doc.moveTo(PM + 10, y + 8 + row * rowH).lineTo(PM + CW - 10, y + 8 + row * rowH).strokeColor('#eef2f7').lineWidth(0.5).stroke();
    }
    doc.font('Helvetica').fontSize(7.5).fillColor(C.muted).text(String(label).toUpperCase(), cx, cy, { width: cellW - 28, characterSpacing: 0.3, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(C.text).text(String(val), cx, cy + 11, { width: cellW - 28, lineBreak: false });
  });
  return y + H + 20;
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
    doc.roundedRect(cx, cy, cw, chH, 6).fillAndStroke(C.primaryBg, '#bfdbfe');
    doc.font('Helvetica').fontSize(8).fillColor(C.primary).text(NAMES[k].toUpperCase(), cx + 10, cy + 7, { width: cw - 16, characterSpacing: 0.3 });
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.text).text(L[k]?.[cfg[k]] || cap(cfg[k]), cx + 10, cy + 19, { width: cw - 16, lineBreak: false });
  });
  return y + rows * (chH + gap) + 14;
}

// ─── Grade Summary ────────────────────────────────────────────────────────────
function drawGrades(doc, ins, bk, y) {
  y = newPage(doc, y, 100);
  y = secHead(doc, y, 'Skor Penilaian');
  const cats = [
    { label: 'KESELURUHAN', score: ins.overall_score,  main: true  },
    { label: 'EKSTERIOR',   score: ins.exterior_score, main: false },
    { label: bk?.vehicle_type === 'motor' ? 'INSTRUMEN' : 'INTERIOR', score: ins.interior_score, main: false },
    { label: 'MESIN',       score: ins.engine_score,   main: false },
    { label: 'KAKI-KAKI',   score: ins.kakikaki_score, main: false },
  ];
  const cw = CW / cats.length - 6, ch = 80;
  cats.forEach((cat, i) => {
    const cx = PM + i * (cw + 8), cy = cat.main ? y - 5 : y, cch = cat.main ? ch + 10 : ch;
    const info = GRADE_MAP[cat.score] || { color: C.muted, desc: '-' };
    doc.roundedRect(cx, cy, cw, cch, 7).fillAndStroke(cat.main ? C.dark : C.white, cat.main ? C.dark : C.border);
    doc.font('Helvetica-Bold').fontSize(cat.main ? 26 : 20).fillColor(cat.main ? '#ffffff' : info.color)
       .text(cat.score || '?', cx, cy + (cat.main ? 16 : 12), { width: cw, align: 'center' });
    doc.font('Helvetica').fontSize(8).fillColor(cat.main ? '#93c5fd' : C.muted)
       .text(cat.label, cx, cy + (cat.main ? 52 : 44), { width: cw, align: 'center', characterSpacing: 0.4 });
    doc.font('Helvetica').fontSize(8.5).fillColor(cat.main ? '#bfdbfe' : info.color)
       .text(info.desc, cx, cy + (cat.main ? 64 : 56), { width: cw, align: 'center' });
  });
  return y + ch + 20;
}

// ─── Keterangan Skor (penjelasan arti Grade A-E) ─────────────────────────────
function drawGradeLegend(doc, y) {
  const rows = ['A','B','C','D','E'];
  y = newPage(doc, y, 40 + rows.length * 16);
  y = secHead(doc, y, 'Keterangan Skor Penilaian');
  doc.font('Helvetica').fontSize(8).fillColor(C.muted)
     .text('Skor dinilai per kategori pada skala A sampai E. Skor Keseluruhan merupakan rata-rata dari skor keempat kategori pemeriksaan (Eksterior, Interior, Mesin, dan Kaki-kaki).',
           PM, y, { width: CW, align: 'justify' });
  y += 22;
  rows.forEach((g) => {
    const info = GRADE_MAP[g];
    doc.roundedRect(PM, y - 2, 20, 14, 4).fillAndStroke(C.white, info.color);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(info.color)
       .text(g, PM, y + 1, { width: 20, align: 'center' });
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.text)
       .text(info.desc, PM + 28, y + 1, { width: 62 });
    doc.font('Helvetica').fontSize(8).fillColor(C.muted)
       .text(info.note, PM + 94, y + 1, { width: CW - 94 });
    y += 17;
  });
  return y + 12;
}

// ─── Keterangan Status Pemeriksaan (legenda BAIK/CUKUP/KURANG/RUSAK/N/A) ─────
function drawStatusLegend(doc, y) {
  const rows = [
    ['baik',   'Komponen berfungsi normal dan dalam kondisi baik. Tidak ditemukan masalah.'],
    ['cukup',  'Masih berfungsi baik, terdapat keausan atau cacat ringan yang wajar sesuai usia pakai.'],
    ['kurang', 'Masih berfungsi, namun terdapat kerusakan atau keausan yang disarankan segera diperbaiki.'],
    ['rusak',  'Tidak berfungsi sebagaimana mestinya atau rusak. Perlu perbaikan/penggantian.'],
    ['na',     'Tidak ada atau tidak dapat diperiksa; komponen tidak terpasang pada unit ini.'],
  ];
  y = newPage(doc, y, 46 + rows.length * 16);
  y = secHead(doc, y, 'Keterangan Status Pemeriksaan');
  doc.font('Helvetica').fontSize(8).fillColor(C.muted)
     .text('Setiap item pada daftar pemeriksaan berikut diberi salah satu status di bawah ini.',
           PM, y, { width: CW });
  y += 16;
  rows.forEach(([key, desc]) => {
    const st = STATUS_MAP[key];
    const bw = 52;
    doc.roundedRect(PM, y - 2, bw, 14, 4).fillAndStroke(st.bg, st.color);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(st.color)
       .text(st.label, PM, y + 1.5, { width: bw, align: 'center', characterSpacing: 0.3 });
    doc.font('Helvetica').fontSize(8).fillColor(C.muted)
       .text(desc, PM + bw + 10, y + 1, { width: CW - bw - 10 });
    y += 17;
  });
  return y + 12;
}

// ─── Price Banner ─────────────────────────────────────────────────────────────
function drawPrice(doc, price, y) {
  const rp = rupiah(price);
  if (!rp) return y;
  y = newPage(doc, y, 55);
  doc.roundedRect(PM, y, CW, 48, 7).fill(C.dark);
  doc.font('Helvetica').fontSize(9).fillColor('#93c5fd').text('ESTIMASI HARGA JUAL KENDARAAN', PM, y + 9, { width: CW, align: 'center', characterSpacing: 0.8 });
  doc.font('Helvetica-Bold').fontSize(19).fillColor('#ffffff').text(rp, PM, y + 22, { width: CW, align: 'center' });
  return y + 48 + 18;
}

// ─── Notes ────────────────────────────────────────────────────────────────────
function drawNotes(doc, ins, y) {
  y = newPage(doc, y, 90);
  y = secHead(doc, y, 'Catatan & Rekomendasi');
  const hw = (CW - 10) / 2;
  const noteT = ins.notes || 'Tidak ada catatan khusus dari inspektor.';
  const recT  = ins.recommendations || 'Kendaraan dalam kondisi prima.';
  const nH = Math.max(55, doc.heightOfString(noteT, { width: hw - 24 }) + 30);
  const rH = Math.max(55, doc.heightOfString(recT,  { width: hw - 24 }) + 30);
  const tot = Math.max(nH, rH);
  doc.roundedRect(PM, y, hw, tot, 6).fillAndStroke(C.primaryBg, '#bfdbfe');
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.primary).text('CATATAN INSPEKTOR', PM + 12, y + 10, { characterSpacing: 0.4 });
  doc.font('Helvetica').fontSize(10).fillColor(C.textSub).text(noteT, PM + 12, y + 24, { width: hw - 22 });
  const rx = PM + hw + 10;
  doc.roundedRect(rx, y, hw, tot, 6).fillAndStroke(C.successBg, '#86efac');
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.success).text('REKOMENDASI PERBAIKAN', rx + 12, y + 10, { characterSpacing: 0.4 });
  doc.font('Helvetica').fontSize(10).fillColor(C.textSub).text(recT, rx + 12, y + 24, { width: hw - 22 });
  return y + tot + 18;
}

// ─── Damage Points ────────────────────────────────────────────────────────────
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

  const cellW = (CW - 18) / 2;     // 2 kolom
  const cellH = cellW * 0.6;
  y = newPage(doc, y, 30 + Math.min(cellH * 2 + 20, 200));
  y = secHead(doc, y, 'Foto Keseluruhan Kendaraan');
  y += 4;

  valid.forEach(([k, label], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    if (col === 0 && row > 0) {
      y += cellH + 22;
      y = newPage(doc, y, cellH + 22); // pindah halaman bila baris tak muat
    }
    const cx = PM + col * (cellW + 18);
    const cy = y;
    const imgPath = resolveImagePath(photos[k]);
    try {
      doc.save();
      doc.roundedRect(cx, cy, cellW, cellH, 10).clip();
      doc.image(imgPath, cx, cy, { cover: [cellW, cellH], align: 'center', valign: 'center' });
      doc.restore();
    } catch (e) {
      doc.roundedRect(cx, cy, cellW, cellH, 10).fill(C.light);
    }
    doc.roundedRect(cx, cy, cellW, cellH, 10).lineWidth(1).stroke(C.border);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(C.text)
       .text(label, cx + 4, cy + cellH + 4, { lineBreak: false });
  });

  return y + cellH + 26;
}

function drawRepairItems(doc, repairField, y) {
  const items = parse(repairField, []);
  if (!Array.isArray(items) || items.length === 0) return y;
  const total = items.reduce((s, r) => s + (Number(r.cost) || 0), 0);
  const fmt = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

  y = newPage(doc, y, 50 + items.length * 20 + 30);
  y = secHead(doc, y, 'Estimasi Biaya Perbaikan');
  y += 4;

  const col2 = PM + CW - 150;   // kolom biaya rata kanan
  // Header
  doc.font('Helvetica-Bold').fontSize(10).fillColor(C.muted);
  doc.text('PART YANG PERLU DIPERBAIKI', PM, y);
  doc.text('ESTIMASI BIAYA', col2, y, { width: 150, align: 'right' });
  y += 16;
  doc.moveTo(PM, y).lineTo(PM + CW, y).lineWidth(0.6).stroke(C.border);
  y += 6;

  items.forEach((r) => {
    y = newPage(doc, y, 20);
    doc.font('Helvetica').fontSize(10.5).fillColor(C.text)
       .text(String(r.part || '-'), PM, y, { width: CW - 160, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.text)
       .text(fmt(Number(r.cost) || 0), col2, y, { width: 150, align: 'right', lineBreak: false });
    y += 18;
  });

  // Total
  doc.moveTo(PM, y).lineTo(PM + CW, y).lineWidth(1).stroke(C.border);
  y += 8;
  doc.font('Helvetica-Bold').fontSize(11).fillColor(C.text)
     .text('TOTAL', PM, y, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(12).fillColor(C.primary)
     .text(fmt(total), col2, y - 1, { width: 150, align: 'right', lineBreak: false });
  return y + 24;
}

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

  y = newPage(doc, y, 40);
  y = secHead(doc, y, `Diagram Kondisi Bodi (${pts.length} titik)`);
  y += 6;

  const boxW = Math.min(CW, 340);
  const boxH = boxW / 2;
  const boxX = PM + (CW - boxW) / 2;
  let gi = 0;

  views.forEach(view => {
    const vpts = pts.filter(p => (p.view || 'atas') === view);
    y = newPage(doc, y, boxH + 34);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(C.primary)
       .text(`TAMPAK ${(VIEW_LABEL[view] || view).toUpperCase()}`, boxX, y, { width: boxW, align: 'center' });
    const gy = y + 14;

    // Sama seperti web: pakai gambar tampak ini; kalau tidak ada, jatuh ke
    // gambar tampak atas / diagram umum (_fallback); terakhir outline bawaan.
    const imgSrc = diagramImages ? (diagramImages[view] || diagramImages._fallback) : '';
    const img = resolveImagePath(imgSrc);
    if (img) {
      try {
        doc.roundedRect(boxX, gy, boxW, boxH, 6).fillAndStroke('#f8fafc', C.border);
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
      doc.circle(px, py, 8).fillAndStroke(st.hex, '#ffffff');
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#ffffff')
         .text(String(gi), px - 8, py - 4, { width: 16, align: 'center', lineBreak: false });
    });
    y = gy + boxH + 16;
  });

  ordered.forEach((p, i) => {
    const st = STATUS_PDF[p.status] || STATUS_PDF.dent;
    y = newPage(doc, y, 22);
    doc.circle(PM + 6, y + 6, 6).fill(st.hex);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#ffffff')
       .text(String(i + 1), PM + 1, y + 2, { width: 10, align: 'center', lineBreak: false });
    const bw = 64;
    doc.roundedRect(PM + 22, y, bw, 14, 3).fill(st.hex);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff')
       .text(st.label.toUpperCase(), PM + 22, y + 4, { width: bw, align: 'center' });
    const viewTag = `[${VIEW_LABEL[p._view] || p._view}] `;
    doc.font('Helvetica').fontSize(10).fillColor(C.text)
       .text(viewTag + (p.note || '-'), PM + 22 + bw + 8, y + 2, { width: CW - 30 - bw - 8 });
    y += 20;
  });
  return y + 10;
}

function drawBodyOutline(doc, bx, by, bw, bh, isMotor) {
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
const CARD_PAD = 10;

// Tinggi satu kartu item checklist (dipakai juga untuk menjaga judul section
// tetap satu halaman dengan kartu pertamanya).
function tinggiKartu(doc, item) {
  const photoList = (item.images || []).slice(0, 6).map((im) => {
    const url = typeof im === 'string' ? im : (im && im.url);
    const caption = typeof im === 'string' ? '' : ((im && im.caption) || '');
    return { path: resolveImagePath(url), caption: caption ? String(caption) : '' };
  }).filter((x) => x.path);
  const capRowH  = photoList.some((p) => p.caption && p.caption.trim().length > 0) ? 14 : 0;
  const hasNote  = item.note && item.note.trim().length > 0;
  const hasVideo = item.video && String(item.video).trim().length > 0;
  const noteH    = hasNote ? doc.heightOfString(item.note, { width: CW - CARD_PAD * 2 - 70 }) + 6 : 0;
  const photoRowH = photoList.length > 0 ? IMG_SIZE + IMG_GAP + 14 + capRowH : 0;
  return CARD_PAD + 20 + (hasNote ? 8 + noteH : 0) + (hasVideo ? 16 : 0) + (photoRowH > 0 ? 10 + photoRowH : 0) + CARD_PAD;
}

function drawChecklist(doc, items, title, y) {
  if (!items || items.length === 0) return y;
  // Judul section + kartu pertama harus muat di halaman yang sama; tanpa ini
  // judul bisa tertinggal sendirian di bawah halaman.
  doc.font('Helvetica').fontSize(9.5);
  y = newPage(doc, y, 28 + tinggiKartu(doc, items[0]) + 6);
  y = secHead(doc, y, title);

  items.forEach((item) => {
    // --- Measure how tall this card needs to be ---
    const info = STATUS_MAP[item.status] || { label: s(item.status).toUpperCase(), color: C.muted, bg: C.light };
    const photoList = (item.images || []).slice(0, 6).map((im) => {
      const url = typeof im === 'string' ? im : (im && im.url);
      const caption = typeof im === 'string' ? '' : ((im && im.caption) || '');
      return { path: resolveImagePath(url), caption: caption ? String(caption) : '' };
    }).filter((x) => x.path);
    const anyCaption  = photoList.some((p) => p.caption && p.caption.trim().length > 0);
    const capRowH     = anyCaption ? 14 : 0;
    const hasNote     = item.note && item.note.trim().length > 0;
    const hasVideo    = item.video && String(item.video).trim().length > 0;

    // Heights of elements inside card
    const badgeRowH = 20;
    const noteH     = hasNote ? doc.heightOfString(item.note, { width: CW - CARD_PAD * 2 - 70 }) + 6 : 0;
    const photoRowH = photoList.length > 0
      ? IMG_SIZE + IMG_GAP + 14 /* label */ + capRowH
      : 0;
    const cardH = CARD_PAD + badgeRowH + (hasNote ? 8 + noteH : 0) + (hasVideo ? 16 : 0) + (photoRowH > 0 ? 10 + photoRowH : 0) + CARD_PAD;

    y = newPage(doc, y, cardH + 6);

    // Card background
    doc.roundedRect(PM, y, CW, cardH, 6).fillAndStroke(C.white, C.border);
    // Left status strip
    doc.rect(PM, y, 4, cardH).fill(info.color);

    let cy = y + CARD_PAD;

    // --- Label + status badge row ---
    doc.font('Helvetica-Bold').fontSize(11).fillColor(C.text)
       .text(s(item.label), PM + 14, cy, { width: CW - 90, lineBreak: false });

    const bw = 52, bh = 16, bx = PM + CW - bw - 8;
    doc.roundedRect(bx, cy - 1, bw, bh, 3).fill(info.bg);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(info.color)
       .text(info.label, bx, cy + 3, { width: bw, align: 'center' });

    cy += badgeRowH;

    // --- Catatan ---
    if (hasNote) {
      cy += 6;
      doc.font('Helvetica').fontSize(9.5).fillColor(C.textSub)
         .text(item.note, PM + 14, cy, { width: CW - CARD_PAD * 2 - 14 });
      cy += noteH;
    }

    // --- Indikator video (PDF tidak dapat memutar video) ---
    if (hasVideo) {
      cy += 4;
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.primary)
         .text('Video terlampir — dapat dilihat pada laporan online.', PM + 14, cy, { width: CW - CARD_PAD * 2 - 14, lineBreak: false });
      cy += 12;
    }

    // --- Foto ---
    if (photoList.length > 0) {
      cy += 10;
      // "FOTO DOKUMENTASI" label
      doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted)
         .text(`FOTO DOKUMENTASI (${photoList.length})`, PM + 14, cy, { characterSpacing: 0.4 });
      cy += 14;

      photoList.forEach((ph, idx) => {
        const imgPath = ph.path;
        const ix = PM + 14 + idx * (IMG_SIZE + IMG_GAP);
        // Make sure photos don't overflow content width
        if (ix + IMG_SIZE > PM + CW - 8) return;
        try {
          // Draw rounded-rect clip frame
          doc.save();
          doc.roundedRect(ix, cy, IMG_SIZE, IMG_SIZE, 5).clip();
          doc.image(imgPath, ix, cy, { width: IMG_SIZE, height: IMG_SIZE, cover: [IMG_SIZE, IMG_SIZE] });
          doc.restore();
          // Border over image
          doc.roundedRect(ix, cy, IMG_SIZE, IMG_SIZE, 5).stroke(C.border);
        } catch (e) {
          // If image fails to load, draw placeholder
          doc.roundedRect(ix, cy, IMG_SIZE, IMG_SIZE, 5).fillAndStroke('#f1f5f9', C.border);
          doc.font('Helvetica').fontSize(8.5).fillColor(C.muted)
             .text('Foto\ntidak\ntampil', ix, cy + IMG_SIZE / 2 - 14, { width: IMG_SIZE, align: 'center' });
        }
        // (#9) Keterangan foto di bawah gambar
        if (ph.caption) {
          doc.font('Helvetica').fontSize(7.5).fillColor(C.textSub)
             .text(ph.caption, ix, cy + IMG_SIZE + 2, { width: IMG_SIZE, align: 'center', lineBreak: false, ellipsis: true });
        }
      });
    }

    y += cardH + 8;
  });

  return y + 6;
}

// ─── Signature ────────────────────────────────────────────────────────────────
function drawSignature(doc, ins, bk, y) {
  y = newPage(doc, y, 70);
  y += 10;
  doc.moveTo(PM, y).lineTo(PW - PM, y).strokeColor(C.border).lineWidth(0.5).stroke();
  y += 18;
  const cols = [
    { label: 'Inspektor',       val: s(bk.inspector_name) },
    { label: 'Tanggal Selesai', val: tgl(ins.completed_at) },
    { label: 'No. Laporan',     val: s(ins.inspection_number) },
  ];
  const sw = CW / 3;
  cols.forEach((col, i) => {
    const sx = PM + sw * i;
    doc.font('Helvetica').fontSize(9).fillColor(C.muted).text(col.label.toUpperCase(), sx, y, { width: sw, align: 'center', characterSpacing: 0.3 });
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.text).text(col.val, sx, y + 13, { width: sw, align: 'center' });
    doc.moveTo(sx + 22, y + 30).lineTo(sx + sw - 22, y + 30).strokeColor(C.border).lineWidth(0.8).stroke();
  });
}

// ─── Footers ─────────────────────────────────────────────────────────────────
function drawFooters(doc, verifyRef) {
  const _verifyRef = verifyRef || { no: '-', printed: '-' };
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    const fy = PH - 32;
    doc.moveTo(PM, fy).lineTo(PW - PM, fy).strokeColor(C.border).lineWidth(0.5).stroke();
    doc.font('Helvetica').fontSize(8.5).fillColor(C.muted)
       .text('Dokumen resmi AutoVision. Dilarang mengubah isi laporan ini.', PM, fy + 8, { width: CW * 0.65, lineBreak: false });
    doc.text(`Halaman ${i + 1} dari ${range.count}`, PM, fy + 8, { width: CW, align: 'right', lineBreak: false });
    // Referensi verifikasi (no. laporan + waktu cetak) — di baris kedua footer
    doc.fontSize(7.5).fillColor(C.muted)
       .text(`Ref: ${s(_verifyRef.no)}  •  Dicetak ${_verifyRef.printed}`, PM, fy + 18, { width: CW, align: 'left', lineBreak: false });
  }
}

// ─── Fitur 2: VIN ─────────────────────────────────────────────────────────────
function drawVin(doc, ins, y) {
  if (!ins.vin) return y;
  y = newPage(doc, y, 56);
  const H = 40;
  doc.roundedRect(PM, y, CW, H, 6).fillAndStroke(C.light, C.border);
  doc.font('Helvetica').fontSize(8).fillColor(C.muted)
     .text('NOMOR IDENTIFIKASI KENDARAAN (VIN)', PM + 12, y + 8, { characterSpacing: 0.4 });
  doc.font('Helvetica-Bold').fontSize(12).fillColor(C.text)
     .text(s(ins.vin), PM + 12, y + 19, { lineBreak: false });
  if (ins.vin_manufacturer) {
    doc.font('Helvetica').fontSize(9.5).fillColor(C.textSub)
       .text(`Manufaktur (WMI): ${ins.vin_manufacturer}`, PM + 12, y + 19, { width: CW - 24, align: 'right' });
  }
  return y + H + 16;
}

// ─── Verifikasi Dokumen (Samsat) ──────────────────────────────────────────────
const SAMSAT_PDF = {
  valid:        { label: 'DOKUMEN VALID (ASLI)', hex: C.success },
  tidak_valid:  { label: 'TIDAK VALID / BODONG', hex: C.danger },
  belum_dicek:  { label: 'BELUM DICEK',          hex: C.muted },
};
function drawSamsat(doc, ins, y) {
  const status = ins.samsat_status || 'belum_dicek';
  const shot = resolveImagePath(ins.samsat_screenshot);
  if (status === 'belum_dicek' && !shot) return y;

  const st = SAMSAT_PDF[status] || SAMSAT_PDF.belum_dicek;
  y = newPage(doc, y, 70);
  y = secHead(doc, y, 'Verifikasi Dokumen (Samsat)');
  y += 4;

  // Baris status
  doc.roundedRect(PM, y, CW, 30, 6).fillAndStroke(C.light, C.border);
  doc.font('Helvetica').fontSize(11).fillColor(C.textSub)
     .text('Status keaslian plat & surat kendaraan:', PM + 12, y + 10, { lineBreak: false });
  const bw = 165, bx = PM + CW - bw - 10;
  doc.roundedRect(bx, y + 7, bw, 16, 3).fill(st.hex);
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#ffffff')
     .text(st.label, bx, y + 12, { width: bw, align: 'center' });
  y += 30 + 8;

  // Screenshot bukti -> HALAMAN SENDIRI, PORTRAIT, tampil besar
  // (screenshot difoto dari HP -> orientasi portrait, jangan diperkecil landscape)
  if (shot) {
    doc.addPage();
    let py = PM + 6;
    py = secHead(doc, py, 'Bukti Screenshot Samsat');
    py += 8;
    try {
      const availH = PH - py - 70;         // sisakan ruang untuk footer
      doc.image(shot, PM, py, { fit: [CW, availH], align: 'center', valign: 'top' });
    } catch (e) { /* abaikan bila gagal dimuat */ }
    return PH - 60; // konten berikutnya (jika ada) mulai di halaman baru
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

  y = newPage(doc, y, 60);
  y = secHead(doc, y, `Pemetaan Kondisi Body (${issues.length} bagian bermasalah)`);
  y += 4;

  if (issues.length === 0) {
    doc.roundedRect(PM, y, CW, 28, 6).fillAndStroke(C.successBg, C.border);
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.success)
       .text('Seluruh panel body dalam kondisi NORMAL.', PM + 12, y + 9, { width: CW - 24 });
    return y + 28 + 16;
  }

  issues.forEach((p) => {
    const info = PANEL_STATUS[p.status] || { label: String(p.status).toUpperCase(), color: C.muted };
    y = newPage(doc, y, 24);
    doc.roundedRect(PM, y, CW, 22, 5).fillAndStroke(C.white, C.border);
    doc.rect(PM, y, 4, 22).fill(info.color);
    doc.font('Helvetica-Bold').fontSize(10).fillColor(C.text)
       .text(s(p.label || p.panel), PM + 14, y + 7, { width: CW - 120, lineBreak: false });
    const bw = 80, bx = PM + CW - bw - 8;
    doc.roundedRect(bx, y + 4, bw, 14, 3).fill(info.color);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff')
       .text(info.label.toUpperCase(), bx, y + 8, { width: bw, align: 'center' });
    y += 26;
  });
  return y + 12;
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

      let y = drawPageHeader(doc, inspection, booking) + 22;
      y = drawVehicle(doc, inspection, booking, y);
      y = drawConfig(doc, inspection, y);
      y = drawVin(doc, inspection, y);
      y = drawSamsat(doc, inspection, y);
      y = drawExteriorPhotos(doc, inspection.images, y);
      y = drawGrades(doc, inspection, booking, y);
      y = drawGradeLegend(doc, y);
      y = drawPrice(doc, inspection.estimated_price, y);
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

      drawSignature(doc, inspection, booking, y);
      drawFooters(doc, { no: inspection.inspection_number || '-', printed: tglJam(new Date()) });
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateInspectionPDF };
