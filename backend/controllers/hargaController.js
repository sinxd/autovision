const db = require('../config/db');
const { logActivity } = require('../utils/activityLog');
const { FAKTOR_BAWAAN, ambilFaktor, simpanFaktor, hitungRekomendasi } = require('../utils/rekomendasiHarga');

// Master harga pasar (Manajemen Kendaraan → Master Harga) dan pratinjau
// rekomendasi harga untuk inspektor. Lihat utils/rekomendasiHarga.js.

const TAHUN_MIN = 1980;
const HARGA_MAKS = 100000000000; // Rp 100 miliar

function validasiEntri(b) {
  const tahunMaks = new Date().getFullYear() + 1;
  const dari = Number(b.year_from);
  const sampai = Number(b.year_to);
  const min = Number(b.price_min);
  const max = Number(b.price_max);
  if (!Number(b.car_model_id)) return 'Model kendaraan wajib dipilih.';
  if (!Number.isInteger(dari) || !Number.isInteger(sampai) || dari < TAHUN_MIN || sampai > tahunMaks) {
    return `Tahun harus di antara ${TAHUN_MIN} dan ${tahunMaks}.`;
  }
  if (dari > sampai) return 'Tahun awal tidak boleh lebih besar dari tahun akhir.';
  if (!(min > 0) || !(max > 0) || max > HARGA_MAKS) return 'Harga bawah dan harga atas wajib diisi dengan benar.';
  if (min > max) return 'Harga bawah tidak boleh lebih besar dari harga atas.';
  return null;
}

const teksOpsional = (v, maks) => {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, maks) : null;
};

// @route GET /api/master/harga   (admin)
const daftarHarga = async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT pr.*, cm.name AS model_name, cb.id AS brand_id, cb.name AS brand_name, cb.vehicle_type
         FROM price_references pr
         JOIN car_models cm ON cm.id = pr.car_model_id
         JOIN car_brands cb ON cb.id = cm.brand_id
        ORDER BY cb.name, cm.name, pr.year_from`
    );
    res.json(rows);
  } catch (e) {
    console.error('[harga] daftar:', e.message);
    res.status(500).json({ message: 'Gagal memuat master harga.' });
  }
};

// @route POST /api/master/harga   (admin)
const tambahHarga = async (req, res) => {
  const salah = validasiEntri(req.body);
  if (salah) return res.status(400).json({ message: salah });
  try {
    const [[model]] = await db.execute('SELECT id FROM car_models WHERE id = ?', [Number(req.body.car_model_id)]);
    if (!model) return res.status(400).json({ message: 'Model kendaraan tidak ditemukan.' });
    const [hasil] = await db.execute(
      `INSERT INTO price_references (car_model_id, year_from, year_to, price_min, price_max, determinants, source)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [Number(req.body.car_model_id), Number(req.body.year_from), Number(req.body.year_to),
       Number(req.body.price_min), Number(req.body.price_max),
       teksOpsional(req.body.determinants, 1000), teksOpsional(req.body.source, 255)]
    );
    await logActivity(req.user.id, 'Menambah Master Harga', `Master harga #${hasil.insertId}`);
    res.status(201).json({ id: hasil.insertId, message: 'Master harga ditambahkan.' });
  } catch (e) {
    console.error('[harga] tambah:', e.message);
    res.status(500).json({ message: 'Gagal menyimpan master harga.' });
  }
};

// @route PUT /api/master/harga/:id   (admin)
const ubahHarga = async (req, res) => {
  const salah = validasiEntri(req.body);
  if (salah) return res.status(400).json({ message: salah });
  try {
    const [hasil] = await db.execute(
      `UPDATE price_references
          SET car_model_id = ?, year_from = ?, year_to = ?, price_min = ?, price_max = ?, determinants = ?, source = ?
        WHERE id = ?`,
      [Number(req.body.car_model_id), Number(req.body.year_from), Number(req.body.year_to),
       Number(req.body.price_min), Number(req.body.price_max),
       teksOpsional(req.body.determinants, 1000), teksOpsional(req.body.source, 255), Number(req.params.id)]
    );
    if (!hasil.affectedRows) return res.status(404).json({ message: 'Master harga tidak ditemukan.' });
    await logActivity(req.user.id, 'Mengubah Master Harga', `Master harga #${req.params.id}`);
    res.json({ message: 'Master harga diperbarui.' });
  } catch (e) {
    console.error('[harga] ubah:', e.message);
    res.status(500).json({ message: 'Gagal menyimpan master harga.' });
  }
};

// @route DELETE /api/master/harga/:id   (admin)
const hapusHarga = async (req, res) => {
  try {
    const [hasil] = await db.execute('DELETE FROM price_references WHERE id = ?', [Number(req.params.id)]);
    if (!hasil.affectedRows) return res.status(404).json({ message: 'Master harga tidak ditemukan.' });
    await logActivity(req.user.id, 'Menghapus Master Harga', `Master harga #${req.params.id}`);
    res.json({ message: 'Master harga dihapus.' });
  } catch (e) {
    console.error('[harga] hapus:', e.message);
    res.status(500).json({ message: 'Gagal menghapus master harga.' });
  }
};

// @route GET /api/master/harga-faktor   (admin, inspektor)
const ambilFaktorHarga = async (req, res) => {
  try {
    res.json(await ambilFaktor());
  } catch (e) {
    res.status(500).json({ message: 'Gagal memuat faktor penyesuaian.' });
  }
};

// @route PUT /api/master/harga-faktor   (admin)
const simpanFaktorHarga = async (req, res) => {
  const b = req.body || {};
  const persen = (v) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 60;
  const nilai = b.nilai || {};
  if (!['A', 'B', 'C', 'D'].every((k) => persen(nilai[k])) || !persen(b.potongPer10rbKm) ||
      !persen(b.maksPotongKm) || !persen(b.pajakMati)) {
    return res.status(400).json({ message: 'Persentase potongan harus di antara 0 dan 60.' });
  }
  const km = (v) => Number.isInteger(Number(v)) && Number(v) >= 1000 && Number(v) <= 100000;
  if (!km(b.kmWajarMobil) || !km(b.kmWajarMotor)) {
    return res.status(400).json({ message: 'Jarak tempuh wajar per tahun harus di antara 1.000 dan 100.000 km.' });
  }
  const f = {
    nilai: { A: Number(nilai.A), B: Number(nilai.B), C: Number(nilai.C), D: Number(nilai.D) },
    kmWajarMobil: Number(b.kmWajarMobil), kmWajarMotor: Number(b.kmWajarMotor),
    potongPer10rbKm: Number(b.potongPer10rbKm), maksPotongKm: Number(b.maksPotongKm), pajakMati: Number(b.pajakMati),
  };
  try {
    await simpanFaktor(f);
    await logActivity(req.user.id, 'Mengubah Faktor Harga', 'Faktor penyesuaian rekomendasi harga');
    res.json({ message: 'Faktor penyesuaian disimpan.', faktor: f, bawaan: FAKTOR_BAWAAN });
  } catch (e) {
    console.error('[harga] faktor:', e.message);
    res.status(500).json({ message: 'Gagal menyimpan faktor penyesuaian.' });
  }
};

// @route POST /api/master/harga/rekomendasi   (inspektor, admin)
// Pratinjau rekomendasi dari isian form inspeksi yang sedang dikerjakan.
const pratinjauRekomendasi = async (req, res) => {
  try {
    const b = req.body || {};
    const r = await hitungRekomendasi({
      car_model_id: b.car_model_id, year: b.year, odometer: b.odometer, odometer_unit: b.odometer_unit,
      vehicle_type: b.vehicle_type, overall_score: b.overall_score, tax_valid_until: b.tax_valid_until,
      repair_items: Array.isArray(b.repair_items) ? b.repair_items : [],
    });
    res.json(r);
  } catch (e) {
    console.error('[harga] pratinjau:', e.message);
    res.status(500).json({ message: 'Gagal menghitung rekomendasi harga.' });
  }
};

module.exports = { daftarHarga, tambahHarga, ubahHarga, hapusHarga, ambilFaktorHarga, simpanFaktorHarga, pratinjauRekomendasi };
