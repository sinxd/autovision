// Validasi nomor telepon pengguna (nomor HP Indonesia, juga dipakai untuk tautan WhatsApp).
// Aturan sama dengan frontend (src/lib/telepon.ts): 08 + 8–11 digit, total 10–13 digit.
const PESAN_TELEPON = 'Nomor telepon tidak valid. Gunakan nomor HP 10–13 digit yang diawali 08 (contoh: 081234567890).';

function normalisasiTelepon(nilai) {
  let t = String(nilai || '').replace(/[\s\-.()]/g, '');
  if (t.startsWith('+62')) t = '0' + t.slice(3);
  else if (t.startsWith('62')) t = '0' + t.slice(2);
  return t;
}

/** Mengembalikan { nomor, pesan }: nomor = bentuk 08xx (atau null bila kosong & tidak wajib), pesan = alasan ditolak. */
function cekTelepon(nilai, wajib = false) {
  const kosong = nilai === undefined || nilai === null || String(nilai).trim() === '';
  if (kosong) return wajib ? { nomor: null, pesan: 'Nomor telepon wajib diisi.' } : { nomor: null, pesan: null };
  const nomor = normalisasiTelepon(nilai);
  return /^08[1-9]\d{7,10}$/.test(nomor) ? { nomor, pesan: null } : { nomor: null, pesan: PESAN_TELEPON };
}

module.exports = { PESAN_TELEPON, normalisasiTelepon, cekTelepon };
