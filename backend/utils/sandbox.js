// ─────────────────────────────────────────────────────────────────────────────
// MODE SANDBOX — untuk uji coba & pengambilan screenshot.
//
// Saat menyala:
//   - booking boleh dijadwalkan HARI INI (normalnya paling cepat besok);
//   - inspektor boleh memulai inspeksi kapan saja, tidak harus tepat di tanggal
//     jadwal (normalnya ditolak bila belum tiba / sudah terlewat);
//   - customer dapat menekan "Simulasi Bayar" sehingga booking langsung lunas
//     tanpa melalui Midtrans;
//   - semua kode email dilewati: login 2FA, pencairan dana, ganti rekening,
//     dan mematikan 2FA (26 Nov 2026).
// Aturan lain (role, kepemilikan, status, jam operasional, dll.) TETAP berlaku.
//
// HANYA UNTUK AKUN PENGUJI (26 Nov 2026): kelonggaran di atas hanya berlaku bagi
// admin dan akun yang dicentang admin sebagai "Akun penguji" (users.is_tester).
// Booking milik akun penguji disebut "booking uji": aturan per-booking (mulai
// inspeksi, tenggat penugasan) mengikuti pemilik booking, dan booking uji hanya
// ditugaskan otomatis ke inspektor penguji. User lain tetap memakai aturan normal
// dan tidak melihat tanda sandbox sama sekali.
//
// Nilainya disimpan di app_settings (setting_key = 'sandbox_mode') dan diubah
// admin dari Dashboard. Dibaca dengan cache singkat agar tidak menambah kueri
// pada setiap permintaan.
// ─────────────────────────────────────────────────────────────────────────────
const db = require('../config/db');

const KEY = 'sandbox_mode';
const CACHE_MS = 5000;
let cache = { value: false, at: 0 };

async function isSandbox() {
  if (Date.now() - cache.at < CACHE_MS) return cache.value;
  try {
    const [rows] = await db.execute('SELECT setting_value FROM app_settings WHERE setting_key = ?', [KEY]);
    cache = { value: rows.length > 0 && String(rows[0].setting_value) === '1', at: Date.now() };
  } catch (e) {
    cache = { value: false, at: Date.now() }; // gagal baca -> anggap mati (aman)
  }
  return cache.value;
}

async function setSandbox(aktif) {
  await db.execute(
    `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [KEY, aktif ? '1' : '0']
  );
  cache = { value: !!aktif, at: Date.now() };
  return !!aktif;
}

// ── Akun penguji ────────────────────────────────────────────────────────────
const cachePenguji = new Map();
async function isPenguji(userId) {
  if (!userId) return false;
  const id = Number(userId);
  const c = cachePenguji.get(id);
  if (c && Date.now() - c.at < CACHE_MS) return c.value;
  let value = false;
  try {
    const [rows] = await db.execute('SELECT role, is_tester FROM users WHERE id = ?', [id]);
    value = rows.length > 0 && (rows[0].role === 'admin' || Number(rows[0].is_tester) === 1);
  } catch (e) {
    value = false; // gagal baca -> anggap bukan penguji (aman)
  }
  cachePenguji.set(id, { value, at: Date.now() });
  return value;
}
const lupakanPenguji = (userId) => cachePenguji.delete(Number(userId));

// Sandbox berlaku bila mode menyala DAN salah satu user yang disebut adalah penguji.
async function sandboxUntuk(...userIds) {
  if (!(await isSandbox())) return false;
  for (const id of userIds) if (await isPenguji(id)) return true;
  return false;
}

// Kondisi SQL "booking uji" (pemilik booking adalah akun penguji) untuk alias tabel bookings.
const SQL_BOOKING_UJI = (a) => `EXISTS (SELECT 1 FROM users pu WHERE pu.id = ${a}.customer_id AND pu.is_tester = 1)`;
// Kondisi SQL sandbox per booking: false bila mode sandbox mati.
async function sqlSandboxBooking(a) {
  return (await isSandbox()) ? SQL_BOOKING_UJI(a) : false;
}

module.exports = { isSandbox, setSandbox, isPenguji, lupakanPenguji, sandboxUntuk, SQL_BOOKING_UJI, sqlSandboxBooking };
