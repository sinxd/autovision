const express = require('express');
const router = express.Router();
const { 
  registerUser, loginUser, getUserProfile, updateUserProfile, 
  updateUserPassword, getUserById, forgotPassword, resetPassword, googleLogin,
  verifyEmail, resendVerification, verifikasiLogin, kirimUlangKodeLogin, aturDuaLangkah
} = require('../controllers/authController');
const { wajibKodeEmail } = require('../middleware/kodeAksi');
const kodeEmail = require('../utils/kodeEmail');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { authLimiter } = require('../middleware/rateLimiter');
const { validateRegister, validateLogin } = require('../middleware/validate');

router.post('/register', authLimiter, validateRegister, registerUser);
router.post('/login', authLimiter, validateLogin, loginUser);
// Verifikasi dua langkah: kode 6 digit dari email (utils/kodeEmail.js)
router.post('/login/verifikasi', authLimiter, verifikasiLogin);
router.post('/login/kirim-ulang', authLimiter, kirimUlangKodeLogin);
router.post('/google', googleLogin);
router.get('/verify-email', verifyEmail);
router.post('/resend-verification', authLimiter, resendVerification);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.get('/profile', protect, getUserProfile);
router.get('/users/:id', protect, getUserById);
router.put('/profile', protect, updateUserProfile);
router.put('/password', protect, updateUserPassword);
// Verifikasi dua langkah: menyalakan langsung, mematikan perlu kode dari email.
router.put('/dua-langkah', protect, (req, res, next) => (req.body.aktif ? aturDuaLangkah(req, res, next) : next()),
  wajibKodeEmail('2fa', {
    muatan: () => ({ aktif: false }),
    setelah: (req, m, body, user) => kodeEmail.peringatan2FA(user, false, req),
  }), aturDuaLangkah);

router.post('/upload-avatar', protect, upload.single('avatar'), upload.compressImage, (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Please upload a file' });
  }
  const baseUrl = process.env.BASE_URL || 'http://localhost:5000';
  const filePath = `/uploads/${req.file.filename}`;
  res.json({ url: baseUrl + filePath });
});

module.exports = router;
