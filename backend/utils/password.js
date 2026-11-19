const crypto = require('crypto');

// Aturan password (permintaan 20 Nov 2026): minimal 8 karakter, wajib mengandung huruf, angka,
// dan karakter khusus. Dipakai untuk registrasi, reset/ganti password, dan akun yang dibuat admin.
const ATURAN_PASSWORD = 'Password minimal 8 karakter dan wajib mengandung huruf, angka, dan karakter khusus (mis. ! @ # ?).';

// Mengembalikan pesan kesalahan bila password tidak memenuhi aturan, atau null bila valid.
function cekPassword(password) {
  const p = String(password || '');
  const valid = p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9\s]/.test(p);
  return valid ? null : ATURAN_PASSWORD;
}

// Password acak yang selalu memenuhi aturan, mis. "Av#42a1b2c3" (reset password oleh admin).
function buatPasswordAcak() {
  return `Av#${crypto.randomInt(10, 100)}${crypto.randomBytes(3).toString('hex')}`;
}

module.exports = { ATURAN_PASSWORD, cekPassword, buatPasswordAcak };
