const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const jwt = require('jsonwebtoken');
const { setSandbox, sandboxUntuk } = require('../utils/sandbox');
const { logActivity } = require('../utils/activityLog');

// Id user dari token (bila ada). Rute ini publik, jadi token tidak wajib.
function idDariToken(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  try { return jwt.verify(h.slice(7), process.env.JWT_SECRET).id; } catch { return null; }
}

// Status mode sandbox UNTUK PEMANGGIL: true hanya bila mode menyala dan pemanggil
// adalah akun penguji (admin / dicentang admin). Tamu & user lain selalu false,
// sehingga mereka tidak melihat tanda maupun fitur sandbox.
router.get('/', async (req, res) => {
  res.json({ sandbox: await sandboxUntuk(idDariToken(req)) });
});

// Menyalakan / mematikan mode sandbox (admin saja).
router.put('/', protect, authorize('admin'), async (req, res) => {
  try {
    const aktif = req.body.enabled === true || req.body.enabled === 'true' || req.body.enabled === 1;
    await setSandbox(aktif);
    await logActivity(req.user.id, aktif ? 'Menyalakan Mode Sandbox' : 'Mematikan Mode Sandbox',
      aktif ? 'Kelonggaran sandbox (booking hari ini, mulai inspeksi kapan saja, simulasi bayar, tanpa kode email) aktif untuk akun penguji.' : 'Aturan normal berlaku kembali.');
    res.json({ sandbox: aktif, message: aktif ? 'Mode sandbox dinyalakan.' : 'Mode sandbox dimatikan.' });
  } catch (e) {
    console.error('[sandbox] toggle:', e.message);
    res.status(500).json({ message: 'Gagal mengubah mode sandbox.' });
  }
});

module.exports = router;
