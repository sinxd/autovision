const rateLimit = require('express-rate-limit');

// Batasi percobaan pada endpoint sensitif (login, lupa password, dll)
// untuk mencegah brute-force dan penyalahgunaan pengiriman email.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,       // 15 menit
  max: 100,                       // longgar; jarang tersentuh saat pemakaian normal
  skipSuccessfulRequests: true,   // hanya hitung percobaan GAGAL (login sukses tak dihitung)
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Terlalu banyak percobaan gagal. Silakan coba lagi dalam 15 menit.'
  }
});

module.exports = { authLimiter };
