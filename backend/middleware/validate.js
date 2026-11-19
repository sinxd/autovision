// Middleware validasi input sederhana (tanpa dependency tambahan).
// Memvalidasi data dari klien di sisi server, sehingga tidak hanya
// mengandalkan validasi frontend (yang bisa dilewati).

const isEmail = (v) =>
  typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

const isNonEmpty = (v) =>
  v !== undefined && v !== null && String(v).trim() !== '';

// Helper: kembalikan 400 dengan daftar error bila ada.
const fail = (res, errors) =>
  res.status(400).json({ message: errors[0], errors });

const validateRegister = (req, res, next) => {
  const { name, email, password } = req.body || {};
  const errors = [];
  if (!isNonEmpty(name)) errors.push('Nama wajib diisi.');
  if (!isEmail(email)) errors.push('Format email tidak valid.');
  if (!isNonEmpty(password) || String(password).length < 6)
    errors.push('Password minimal 6 karakter.');
  if (errors.length) return fail(res, errors);
  next();
};

const validateLogin = (req, res, next) => {
  const { email, password } = req.body || {};
  const errors = [];
  if (!isEmail(email)) errors.push('Format email tidak valid.');
  if (!isNonEmpty(password)) errors.push('Password wajib diisi.');
  if (errors.length) return fail(res, errors);
  next();
};

// Alamat dianggap wajar bila cukup panjang DAN terdiri dari beberapa kata.
// Tujuannya menolak isian asal seperti "A" atau "-", bukan menuntut format baku,
// karena penulisan alamat di Indonesia sangat beragam.
const ALAMAT_MIN_KARAKTER = 15;
const ALAMAT_MIN_KATA = 3;
const alamatWajar = (v) => {
  if (typeof v !== 'string') return false;
  const t = v.trim().replace(/\s+/g, ' ');
  if (t.length < ALAMAT_MIN_KARAKTER) return false;
  if (t.split(' ').filter(Boolean).length < ALAMAT_MIN_KATA) return false;
  // Tolak isian yang hanya berupa karakter berulang, mis. "aaaaaaaaaaaaaaa".
  if (/^(.)\1+$/.test(t.replace(/\s/g, ''))) return false;
  return true;
};

// Nomor telepon Indonesia: 9-15 digit, boleh diawali +62 / 62 / 0.
const teleponWajar = (v) => {
  if (!v) return true; // opsional
  const d = String(v).replace(/[^\d]/g, '');
  return d.length >= 9 && d.length <= 15;
};

const validateBooking = (req, res, next) => {
  const {
    city_id, category_id, scheduled_date, scheduled_time, vehicle_type,
    address, contact_phone
  } = req.body || {};
  const errors = [];

  // Sesuai proposal: booking wajib memilih PAKET/KATEGORI (bukan merek/model).
  if (!isNonEmpty(city_id)) errors.push('Kota wajib dipilih.');
  if (!isNonEmpty(category_id)) errors.push('Paket inspeksi wajib dipilih.');

  if (vehicle_type && !['mobil', 'motor'].includes(vehicle_type))
    errors.push('Jenis kendaraan tidak valid.');

  if (!isNonEmpty(scheduled_date)) errors.push('Tanggal inspeksi wajib diisi.');
  if (!isNonEmpty(scheduled_time)) errors.push('Jam inspeksi wajib diisi.');

  // Tanggal inspeksi tidak boleh di masa lalu
  if (isNonEmpty(scheduled_date)) {
    const d = new Date(scheduled_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (isNaN(d.getTime())) errors.push('Format tanggal inspeksi tidak valid.');
    else if (d < today) errors.push('Tanggal inspeksi tidak boleh di masa lalu.');
  }

  // Alamat harus dapat dipakai inspektor untuk benar-benar menemukan lokasi.
  if (!isNonEmpty(address)) {
    errors.push('Alamat lengkap wajib diisi.');
  } else if (!alamatWajar(address)) {
    errors.push(
      `Alamat lengkap terlalu singkat. Tuliskan minimal ${ALAMAT_MIN_KARAKTER} karakter ` +
      'beserta nama jalan, nomor, dan patokan agar inspektor dapat menemukan lokasi.'
    );
  }

  if (!teleponWajar(contact_phone)) {
    errors.push('Nomor telepon tidak valid (9-15 digit).');
  }

  if (errors.length) return fail(res, errors);
  next();
};

module.exports = { validateRegister, validateLogin, validateBooking };
