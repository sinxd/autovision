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

module.exports = { isSandbox, setSandbox };
