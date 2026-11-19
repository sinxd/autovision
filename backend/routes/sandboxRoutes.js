const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const { isSandbox, setSandbox } = require('../utils/sandbox');
const { logActivity } = require('../utils/activityLog');

// Status mode sandbox. Publik, karena halaman booking tamu (belum login) juga
// perlu tahu apakah tanggal hari ini boleh dipilih.
router.get('/', async (req, res) => {
  res.json({ sandbox: await isSandbox() });
});

// Menyalakan / mematikan mode sandbox (admin saja).
router.put('/', protect, authorize('admin'), async (req, res) => {
  try {
    const aktif = req.body.enabled === true || req.body.enabled === 'true' || req.body.enabled === 1;
    await setSandbox(aktif);
    await logActivity(req.user.id, aktif ? 'Menyalakan Mode Sandbox' : 'Mematikan Mode Sandbox',
      aktif ? 'Booking hari ini, mulai inspeksi tanpa batas tanggal, dan simulasi bayar diaktifkan.' : 'Aturan normal berlaku kembali.');
    res.json({ sandbox: aktif, message: aktif ? 'Mode sandbox dinyalakan.' : 'Mode sandbox dimatikan.' });
  } catch (e) {
    console.error('[sandbox] toggle:', e.message);
    res.status(500).json({ message: 'Gagal mengubah mode sandbox.' });
  }
});

module.exports = router;
