const db = require('../config/db');
const { PROVINSI, cariKota, rapikan } = require('../utils/wilayah');
const { nonaktifkanKotaTanpaInspektor, kotaPunyaInspektor } = require('../utils/kotaLayanan');

// --- Cities ---
const getCities = async (req, res) => {
  try {
    await nonaktifkanKotaTanpaInspektor();
    // Sertakan jumlah inspektor aktif yang bertugas di tiap kota, agar admin
    // dapat langsung melihat kota mana yang belum memiliki inspektor.
    const [cities] = await db.execute(
      `SELECT c.*,
              (SELECT COUNT(*) FROM users u
                WHERE u.role = 'inspector' AND u.is_active = 1 AND u.city_id = c.id) AS inspector_count
       FROM cities c ORDER BY c.name ASC`
    );
    res.json(cities);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Daftar inspektor yang bertugas di sebuah kota
// @route   GET /api/master/cities/:id/inspectors
// @access  Private (admin)
const getCityInspectors = async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT u.id, u.name, u.email, u.phone, u.avatar, u.is_active,
              (SELECT ROUND(AVG(r.rating),1) FROM inspector_reviews r WHERE r.inspector_id = u.id) AS avg_rating,
              (SELECT COUNT(*) FROM bookings b
                WHERE b.inspector_id = u.id
                  AND b.status IN ('confirmed','in_progress','pending_review')) AS tugas_aktif
       FROM users u
       WHERE u.role = 'inspector' AND u.city_id = ?
       ORDER BY u.is_active DESC, u.name ASC`,
      [req.params.id]
    );
    res.json(rows);
  } catch (error) {
    console.error('[master] getCityInspectors:', error.message);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Daftar resmi provinsi -> kabupaten/kota (untuk pilihan di form kota layanan)
// @route   GET /api/master/wilayah
// @access  Private (admin)
const getWilayah = (req, res) => {
  res.json(PROVINSI.map((p) => ({ nama: p.nama, kota: p.kota.map((k) => k.nama) })));
};

// Kota layanan wajib dipilih dari daftar resmi Kemendagri dan tidak boleh ganda.
// Mengembalikan { kota, provinsi } (data resmi) atau { pesan } bila ditolak.
async function periksaKota(name, province, abaikanId = null) {
  const hasil = cariKota(province, name);
  if (!hasil) {
    return { pesan: 'Pilih provinsi dan kota/kabupaten dari daftar resmi.' };
  }
  const [ganda] = await db.execute(
    'SELECT id FROM cities WHERE LOWER(TRIM(name)) = ? AND id <> ?',
    [rapikan(hasil.kota.nama), abaikanId || 0]
  );
  if (ganda.length) return { pesan: `${hasil.kota.nama} sudah ada di daftar kota layanan.` };
  return hasil;
}

const createCity = async (req, res) => {
  try {
    const cek = await periksaKota(req.body.name, req.body.province);
    if (cek.pesan) return res.status(400).json({ message: cek.pesan });
    const { kota, provinsi } = cek;
    // Koordinat pusat kabupaten/kota ikut diisi, dipakai untuk memeriksa titik lokasi booking.
    // Kota baru belum punya inspektor, jadi dimulai NONAKTIF; diaktifkan setelah ada inspektor.
    const [result] = await db.execute(
      'INSERT INTO cities (name, province, latitude, longitude, is_active) VALUES (?, ?, ?, ?, 0)',
      [kota.nama, provinsi.nama, kota.lat ?? null, kota.lng ?? null]
    );
    res.status(201).json({ id: result.insertId, name: kota.nama, province: provinsi.nama, is_active: 0 });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateCity = async (req, res) => {
  try {
    const cek = await periksaKota(req.body.name, req.body.province, req.params.id);
    if (cek.pesan) return res.status(400).json({ message: cek.pesan });
    const { kota, provinsi } = cek;
    const [[lama]] = await db.execute('SELECT name FROM cities WHERE id = ?', [req.params.id]);
    if (!lama) return res.status(404).json({ message: 'Kota tidak ditemukan.' });
    if (rapikan(lama.name) === rapikan(kota.nama)) {
      await db.execute('UPDATE cities SET name = ?, province = ? WHERE id = ?', [kota.nama, provinsi.nama, req.params.id]);
    } else {
      // Ganti ke kota lain -> koordinat ikut diganti ke pusat kota yang baru.
      await db.execute(
        'UPDATE cities SET name = ?, province = ?, latitude = ?, longitude = ? WHERE id = ?',
        [kota.nama, provinsi.nama, kota.lat ?? null, kota.lng ?? null, req.params.id]
      );
    }
    res.json({ message: 'City updated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const toggleCityStatus = async (req, res) => {
  const { is_active } = req.body;
  try {
    if (Number(is_active) === 1 && !(await kotaPunyaInspektor(req.params.id))) {
      return res.status(400).json({
        message: 'Kota belum punya inspektor aktif. Tugaskan inspektor ke kota ini dulu di Manajemen User, baru aktifkan.'
      });
    }
    await db.execute('UPDATE cities SET is_active = ? WHERE id = ?', [is_active, req.params.id]);
    res.json({ message: 'City status updated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteCity = async (req, res) => {
  try {
    await db.execute('DELETE FROM cities WHERE id = ?', [req.params.id]);
    res.json({ message: 'City deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- Brands ---
const getBrands = async (req, res) => {
  const { type } = req.query; // 'mobil' or 'motor'
  try {
    let query = 'SELECT * FROM car_brands';
    let params = [];
    if (type) {
      query += ' WHERE vehicle_type = ?';
      params.push(type);
    }
    query += ' ORDER BY name ASC';
    const [brands] = await db.execute(query, params);
    res.json(brands);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getModelsByBrand = async (req, res) => {
  try {
    const [models] = await db.execute(
      'SELECT * FROM car_models WHERE brand_id = ? ORDER BY name ASC',
      [req.params.brandId]
    );
    res.json(models);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getVariantsByModel = async (req, res) => {
  try {
    const [variants] = await db.execute(
      'SELECT * FROM car_variants WHERE model_id = ? ORDER BY name ASC',
      [req.params.modelId]
    );
    res.json(variants);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- CRUD for Brands ---
const createBrand = async (req, res) => {
  const { name, inspection_price, vehicle_type } = req.body;
  try {
    await db.execute('INSERT INTO car_brands (name, inspection_price, vehicle_type) VALUES (?, ?, ?)', [name, inspection_price, vehicle_type || 'mobil']);
    res.status(201).json({ message: 'Brand created' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateBrand = async (req, res) => {
  const { name, inspection_price, vehicle_type } = req.body;
  try {
    await db.execute('UPDATE car_brands SET name = ?, inspection_price = ?, vehicle_type = ? WHERE id = ?', [name, inspection_price, vehicle_type || 'mobil', req.params.id]);
    res.json({ message: 'Brand updated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteBrand = async (req, res) => {
  try {
    await db.execute('DELETE FROM car_brands WHERE id = ?', [req.params.id]);
    res.json({ message: 'Brand deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- Vehicle Categories (harga inspeksi per kategori, sesuai proposal) ---
const getCategories = async (req, res) => {
  try {
    const { vehicle_type } = req.query;
    let sql = 'SELECT * FROM vehicle_categories';
    const params = [];
    if (vehicle_type) { sql += ' WHERE vehicle_type = ?'; params.push(vehicle_type); }
    sql += ' ORDER BY vehicle_type ASC, price ASC';
    const [rows] = await db.execute(sql, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateCategory = async (req, res) => {
  const { name, price } = req.body;
  try {
    await db.execute('UPDATE vehicle_categories SET name = ?, price = ? WHERE id = ?',
      [name, Math.round(Number(price)) || 0, req.params.id]);
    res.json({ message: 'Category updated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- CRUD for Models ---
const createModel = async (req, res) => {
  const { brand_id, name, category_id } = req.body;
  try {
    await db.execute('INSERT INTO car_models (brand_id, name, category_id) VALUES (?, ?, ?)', [brand_id, name, category_id || null]);
    res.status(201).json({ message: 'Model created' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateModel = async (req, res) => {
  const { name, category_id } = req.body;
  try {
    await db.execute('UPDATE car_models SET name = ?, category_id = ? WHERE id = ?', [name, category_id || null, req.params.id]);
    res.json({ message: 'Model updated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteModel = async (req, res) => {
  try {
    await db.execute('DELETE FROM car_models WHERE id = ?', [req.params.id]);
    res.json({ message: 'Model deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- CRUD for Variants ---
const createVariant = async (req, res) => {
  const { model_id, name } = req.body;
  try {
    await db.execute('INSERT INTO car_variants (model_id, name) VALUES (?, ?)', [model_id, name]);
    res.status(201).json({ message: 'Variant created' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateVariant = async (req, res) => {
  const { name } = req.body;
  try {
    await db.execute('UPDATE car_variants SET name = ? WHERE id = ?', [name, req.params.id]);
    res.json({ message: 'Variant updated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteVariant = async (req, res) => {
  try {
    await db.execute('DELETE FROM car_variants WHERE id = ?', [req.params.id]);
    res.json({ message: 'Variant deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- Workshops (Bengkel Rekomendasi) ---
// Bengkel bisa diisi manual atau dipilih dari Google Maps (kolom place_id).
// Data bengkel Google (nama, alamat, telepon, rating) diambil langsung dari
// Google Places API saat ditampilkan; lihat utils/googlePlaces.js.
const places = require('../utils/googlePlaces');
const urutBengkel = (a, b) =>
  (Number(b.rating) || 0) - (Number(a.rating) || 0) || String(a.name || '').localeCompare(String(b.name || ''), 'id');

// Public: daftar bengkel aktif, bisa difilter ?city_id= & ?vehicle_type=
const getWorkshops = async (req, res) => {
  const { city_id, vehicle_type } = req.query;
  try {
    let sql = `SELECT w.*, c.name AS city_name 
               FROM workshops w 
               LEFT JOIN cities c ON w.city_id = c.id 
               WHERE w.is_active = 1`;
    const params = [];
    if (city_id) { sql += ' AND w.city_id = ?'; params.push(city_id); }
    if (vehicle_type) {
      sql += ' AND (w.vehicle_type = ? OR w.vehicle_type = "semua")';
      params.push(vehicle_type);
    }
    sql += ' ORDER BY w.rating DESC, w.name ASC';
    const [rows] = await db.execute(sql, params);
    const lengkap = await places.lengkapiBengkel(rows);
    // Bengkel Google yang sudah tutup permanen tidak ditawarkan ke customer
    res.json(lengkap.filter((w) => !w.closed_permanently).sort(urutBengkel));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: semua bengkel (termasuk non-aktif)
const getAllWorkshops = async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT w.*, c.name AS city_name 
       FROM workshops w LEFT JOIN cities c ON w.city_id = c.id 
       ORDER BY w.created_at DESC`
    );
    res.json(await places.lengkapiBengkel(rows));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: cari bengkel di Google Maps, ?q=bengkel mobil&city_id=3
const cariBengkelGoogle = async (req, res) => {
  if (!places.placesAktif()) {
    return res.status(503).json({ message: 'Pencarian Google Maps belum aktif: GOOGLE_PLACES_API_KEY belum diisi di server.' });
  }
  const q = String(req.query.q || '').trim();
  if (q.length < 3) return res.status(400).json({ message: 'Kata kunci minimal 3 huruf.' });
  try {
    let kota = '';
    if (req.query.city_id) {
      const [[c]] = await db.execute('SELECT name FROM cities WHERE id = ?', [req.query.city_id]);
      kota = c?.name || '';
    }
    const teks = kota && !q.toLowerCase().includes(kota.toLowerCase()) ? `${q} ${kota}` : q;
    const hasil = await places.cariTempat(teks);
    const [ada] = await db.execute('SELECT place_id FROM workshops WHERE place_id IS NOT NULL');
    const sudah = new Set(ada.map((r) => r.place_id));
    res.json(hasil.map((h) => ({ ...h, sudah_ada: sudah.has(h.place_id) })));
  } catch (error) {
    res.status(error.status || 500).json({ message: `Pencarian Google Maps gagal: ${error.message}` });
  }
};

const createWorkshop = async (req, res) => {
  const { name, city_id, address, phone, specialization, vehicle_type, rating, place_id } = req.body;
  // Bengkel dari Google Maps: simpan place ID saja (lihat utils/googlePlaces.js)
  if (place_id) {
    if (!city_id) return res.status(400).json({ message: 'Pilih kota bengkel.' });
    try {
      const [[dobel]] = await db.execute('SELECT id FROM workshops WHERE place_id = ?', [place_id]);
      if (dobel) return res.status(409).json({ message: 'Bengkel ini sudah ada di daftar.' });
      await places.detailTempat(String(place_id)); // memastikan place ID valid
      const [result] = await db.execute(
        `INSERT INTO workshops (name, city_id, address, phone, specialization, vehicle_type, rating, place_id)
         VALUES ('', ?, NULL, NULL, ?, ?, NULL, ?)`,
        [Number(city_id), specialization || null, vehicle_type || 'semua', String(place_id)]
      );
      return res.status(201).json({ id: result.insertId, message: 'Bengkel dari Google Maps ditambahkan' });
    } catch (error) {
      return res.status(error.status || 500).json({ message: error.message });
    }
  }
  if (!name) return res.status(400).json({ message: 'Nama bengkel wajib diisi' });
  try {
    const [result] = await db.execute(
      `INSERT INTO workshops (name, city_id, address, phone, specialization, vehicle_type, rating)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        city_id ? Number(city_id) : null,
        address || null,
        phone || null,
        specialization || null,
        vehicle_type || 'semua',
        rating ? Number(rating) : 4.5,
      ]
    );
    res.status(201).json({ id: result.insertId, message: 'Bengkel ditambahkan' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateWorkshop = async (req, res) => {
  const { name, city_id, address, phone, specialization, vehicle_type, rating } = req.body;
  try {
    // Bengkel Google: nama/alamat/telepon/rating mengikuti Google, yang bisa diubah
    // hanya kota, jenis kendaraan, dan spesialisasi.
    const [[w]] = await db.execute('SELECT place_id FROM workshops WHERE id = ?', [req.params.id]);
    if (!w) return res.status(404).json({ message: 'Bengkel tidak ditemukan' });
    if (w.place_id) {
      await db.execute(
        'UPDATE workshops SET city_id = ?, specialization = ?, vehicle_type = ? WHERE id = ?',
        [city_id ? Number(city_id) : null, specialization || null, vehicle_type || 'semua', req.params.id]
      );
      return res.json({ message: 'Bengkel diperbarui' });
    }
    await db.execute(
      `UPDATE workshops SET name = ?, city_id = ?, address = ?, phone = ?, 
       specialization = ?, vehicle_type = ?, rating = ? WHERE id = ?`,
      [
        name,
        city_id ? Number(city_id) : null,
        address || null,
        phone || null,
        specialization || null,
        vehicle_type || 'semua',
        rating ? Number(rating) : 4.5,
        req.params.id,
      ]
    );
    res.json({ message: 'Bengkel diperbarui' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const toggleWorkshopStatus = async (req, res) => {
  const { is_active } = req.body;
  try {
    await db.execute('UPDATE workshops SET is_active = ? WHERE id = ?', [is_active ? 1 : 0, req.params.id]);
    res.json({ message: 'Status bengkel diperbarui' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteWorkshop = async (req, res) => {
  try {
    await db.execute('DELETE FROM workshops WHERE id = ?', [req.params.id]);
    res.json({ message: 'Bengkel dihapus' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- App Settings (key-value), mis. gambar diagram bodi (#10) ---
const ensureSettingsTable = async () => {
  await db.execute(
    `CREATE TABLE IF NOT EXISTS app_settings (
       setting_key VARCHAR(100) PRIMARY KEY,
       setting_value TEXT,
       updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
     )`
  );
};

const getSettings = async (req, res) => {
  try {
    await ensureSettingsTable();
    const [rows] = await db.execute('SELECT setting_key, setting_value FROM app_settings');
    const obj = {};
    rows.forEach((r) => { obj[r.setting_key] = r.setting_value; });
    res.json(obj);
  } catch (error) {
    // Bila tabel belum ada, kembalikan objek kosong agar app tetap jalan.
    res.json({});
  }
};

// @desc    Daftar SELURUH model kendaraan beserta merek dan kategori/paketnya.
//          Dipakai pada form booking agar customer yang tidak tahu jenis bodi
//          mobilnya (SUV/MPV/LCGC/dsb.) cukup mencari nama mobilnya, lalu paket
//          yang sesuai dipilihkan oleh sistem.
// @route   GET /api/master/models-directory?vehicle_type=mobil
// @access  Public
const getModelsDirectory = async (req, res) => {
  try {
    const vehicleType = req.query.vehicle_type === 'motor' ? 'motor' : 'mobil';
    const [rows] = await db.execute(
      `SELECT m.id        AS model_id,
              m.name      AS model_name,
              b.id        AS brand_id,
              b.name      AS brand_name,
              vc.id       AS category_id,
              vc.name     AS category_name,
              vc.price    AS category_price
       FROM car_models m
       JOIN car_brands b       ON m.brand_id = b.id
       LEFT JOIN vehicle_categories vc ON m.category_id = vc.id
       WHERE m.category_id IS NOT NULL AND vc.vehicle_type = ?
       ORDER BY b.name ASC, m.name ASC`,
      [vehicleType]
    );
    res.json(rows);
  } catch (error) {
    console.error('[master] getModelsDirectory:', error.message);
    res.status(500).json({ message: error.message });
  }
};

const updateSetting = async (req, res) => {
  const { key, value } = req.body;
  if (!key) return res.status(400).json({ message: 'key wajib diisi' });
  try {
    await ensureSettingsTable();
    await db.execute(
      `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value ?? null]
    );
    res.json({ message: 'Pengaturan tersimpan', key, value: value ?? null });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getCities,
  createCity,
  updateCity,
  getWilayah,
  toggleCityStatus,
  deleteCity,
  getBrands,
  getModelsByBrand,
  getCategories,
  updateCategory,
  getVariantsByModel,
  createBrand,
  updateBrand,
  deleteBrand,
  createModel,
  updateModel,
  deleteModel,
  createVariant,
  updateVariant,
  deleteVariant,
  getWorkshops,
  getAllWorkshops,
  cariBengkelGoogle,
  createWorkshop,
  updateWorkshop,
  toggleWorkshopStatus,
  deleteWorkshop,
  getSettings,
  updateSetting,
  getModelsDirectory,
  getCityInspectors,
};
