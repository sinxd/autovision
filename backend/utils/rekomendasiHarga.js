const db = require('../config/db');

// ─────────────────────────────────────────────────────────────────────────────
// Penilaian kesesuaian harga (proposal bagian 9):
//  1. Master harga (tabel price_references) berisi kisaran harga pasar per model
//     kendaraan dan rentang tahun, diperbarui admin secara berkala.
//  2. Kisaran tersebut disesuaikan dengan hasil inspeksi (nilai keseluruhan,
//     jarak tempuh, pajak, dan biaya perbaikan) menjadi rekomendasi harga.
//  3. Harga yang ditawarkan penjual dibandingkan dengan rekomendasi tersebut.
// Rekomendasi bersifat acuan untuk negosiasi, bukan harga pasti.
// ─────────────────────────────────────────────────────────────────────────────

const KUNCI_FAKTOR = 'faktor_harga';
const FAKTOR_BAWAAN = {
  nilai: { A: 0, B: 5, C: 12, D: 20 }, // potongan (%) menurut nilai keseluruhan
  kmWajarMobil: 15000,                 // jarak tempuh wajar per tahun (km)
  kmWajarMotor: 10000,
  potongPer10rbKm: 2,                  // potongan (%) per 10.000 km di atas wajar
  maksPotongKm: 15,                    // batas potongan karena jarak tempuh (%)
  pajakMati: 3,                        // potongan (%) bila pajak kendaraan sudah lewat
};

const angka = (v, cadangan) => (Number.isFinite(Number(v)) ? Number(v) : cadangan);

/** Faktor penyesuaian yang berlaku (pengaturan admin digabung dengan nilai bawaan). */
async function ambilFaktor() {
  let simpan = {};
  try {
    const [rows] = await db.execute('SELECT setting_value FROM app_settings WHERE setting_key = ?', [KUNCI_FAKTOR]);
    if (rows.length) simpan = JSON.parse(rows[0].setting_value || '{}') || {};
  } catch (e) { /* pakai nilai bawaan */ }
  const b = FAKTOR_BAWAAN;
  return {
    nilai: {
      A: angka(simpan.nilai?.A, b.nilai.A), B: angka(simpan.nilai?.B, b.nilai.B),
      C: angka(simpan.nilai?.C, b.nilai.C), D: angka(simpan.nilai?.D, b.nilai.D),
    },
    kmWajarMobil: angka(simpan.kmWajarMobil, b.kmWajarMobil),
    kmWajarMotor: angka(simpan.kmWajarMotor, b.kmWajarMotor),
    potongPer10rbKm: angka(simpan.potongPer10rbKm, b.potongPer10rbKm),
    maksPotongKm: angka(simpan.maksPotongKm, b.maksPotongKm),
    pajakMati: angka(simpan.pajakMati, b.pajakMati),
  };
}

async function simpanFaktor(f) {
  await db.execute(
    `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [KUNCI_FAKTOR, JSON.stringify(f)]
  );
}

const bulat = (n) => Math.max(0, Math.round(n / 10000) * 10000);
const parseJson = (v, cadangan) => {
  if (v == null || v === '') return cadangan;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch (e) { return cadangan; }
};

/** Entri master harga untuk model dan tahun kendaraan (yang terbaru bila ada beberapa). */
async function cariMaster(carModelId, tahun) {
  const [rows] = await db.execute(
    `SELECT * FROM price_references
      WHERE car_model_id = ? AND ? BETWEEN year_from AND year_to
      ORDER BY updated_at DESC, id DESC LIMIT 1`,
    [Number(carModelId), Number(tahun)]
  );
  return rows[0] || null;
}

/** Hitung rekomendasi harga dari kisaran harga pasar dan data hasil inspeksi. */
async function hitungRekomendasi(d) {
  if (!d.car_model_id || !d.year) return { ada: false, alasan: 'Model dan tahun kendaraan belum diisi.' };
  const master = await cariMaster(d.car_model_id, d.year);
  if (!master) return { ada: false, alasan: 'Belum ada data harga pasar untuk model dan tahun ini.' };
  const f = await ambilFaktor();
  const penyesuaian = [];
  // 1. Nilai keseluruhan hasil inspeksi (A/B/C/D)
  const pNilai = f.nilai[d.overall_score] || 0;
  if (pNilai) penyesuaian.push({ faktor: `Nilai keseluruhan ${d.overall_score}`, persen: -pNilai });
  // 2. Jarak tempuh di atas batas wajar sesuai umur kendaraan
  const umur = Math.max(1, new Date().getFullYear() - Number(d.year));
  const km = Number(d.odometer || 0) * (d.odometer_unit === 'mi' ? 1.609 : 1);
  const lebih = km - umur * (d.vehicle_type === 'motor' ? f.kmWajarMotor : f.kmWajarMobil);
  const pKm = lebih > 0 ? Math.min(f.maksPotongKm, Math.floor(lebih / 10000) * f.potongPer10rbKm) : 0;
  if (pKm) penyesuaian.push({ faktor: `Jarak tempuh ${Math.round(lebih).toLocaleString('id-ID')} km di atas wajar`, persen: -pKm });
  // 3. Pajak kendaraan sudah lewat masa berlakunya
  if (d.tax_valid_until && new Date(d.tax_valid_until) < new Date()) {
    penyesuaian.push({ faktor: 'Pajak kendaraan sudah lewat', persen: -f.pajakMati });
  }
  const kali = 1 + penyesuaian.reduce((s, p) => s + p.persen, 0) / 100;
  // 4. Estimasi biaya perbaikan dari inspektor dikurangkan langsung
  const biaya = parseJson(d.repair_items, []).reduce((s, r) => s + (Number(r.cost) || 0), 0);
  if (biaya > 0) penyesuaian.push({ faktor: 'Estimasi biaya perbaikan', nominal: -biaya });
  return {
    ada: true,
    master_id: master.id,
    dasar_min: Number(master.price_min),
    dasar_max: Number(master.price_max),
    keterangan: master.determinants || null,
    sumber: master.source || null,
    penyesuaian,
    min: bulat(Number(master.price_min) * kali - biaya),
    max: bulat(Number(master.price_max) * kali - biaya),
  };
}

/** Bandingkan harga penawaran penjual dengan kisaran rekomendasi. */
function nilaiKesesuaian(hargaPenawaran, min, max) {
  const h = Number(hargaPenawaran);
  if (!h || min == null || max == null) return null;
  if (h < Number(min)) return 'di_bawah';
  if (h > Number(max)) return 'di_atas';
  return 'wajar';
}

/**
 * Middleware rute "kirim laporan": rekomendasi dihitung dari data inspeksi yang
 * tersimpan lalu disimpan sebagai cuplikan pada inspeksi, sehingga laporan yang
 * sudah terbit tidak berubah walaupun master harga diperbarui kemudian.
 */
async function simpanSaatKirim(req, res, next) {
  try {
    const [[ins]] = await db.execute(
      'SELECT * FROM inspections WHERE id = ? AND inspector_id = ? AND status = "in_progress"',
      [req.params.id, req.user.id]
    );
    if (ins) {
      const r = await hitungRekomendasi(ins);
      await db.execute(
        'UPDATE inspections SET price_reco_min = ?, price_reco_max = ?, price_reco_detail = ? WHERE id = ?',
        [r.ada ? r.min : null, r.ada ? r.max : null, JSON.stringify(r), ins.id]
      );
    }
  } catch (e) {
    console.error('[harga] simpan rekomendasi:', e.message);
  }
  next();
}

module.exports = { FAKTOR_BAWAAN, ambilFaktor, simpanFaktor, hitungRekomendasi, nilaiKesesuaian, simpanSaatKirim };
