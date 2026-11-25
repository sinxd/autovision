// Notifikasi push browser (lihat utils/webPush.js).
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { kunciPublik, simpanLangganan, hapusLangganan, kirimPush } = require('../utils/webPush');

// Kunci publik VAPID untuk browser. Publik; null bila push belum diaktifkan di server.
router.get('/kunci', (req, res) => {
  const kunci = kunciPublik();
  res.json({ aktif: !!kunci, kunci });
});

// Simpan langganan browser ini untuk user yang sedang login.
router.post('/langganan', protect, async (req, res) => {
  try {
    if (!kunciPublik()) return res.status(503).json({ message: 'Notifikasi push belum diaktifkan di server.' });
    const ok = await simpanLangganan(req.user.id, req.body.langganan, req.headers['user-agent']);
    if (!ok) return res.status(400).json({ message: 'Data langganan notifikasi tidak valid.' });
    res.json({ message: 'Notifikasi aktif di perangkat ini.' });
  } catch (e) {
    console.error('[push] simpan langganan:', e.message);
    res.status(500).json({ message: 'Gagal mengaktifkan notifikasi.' });
  }
});

// Lepas langganan browser ini dari akun (dipanggil saat logout / mematikan notifikasi).
router.post('/berhenti', protect, async (req, res) => {
  try {
    await hapusLangganan(req.user.id, req.body.endpoint);
    res.json({ message: 'Notifikasi dimatikan di perangkat ini.' });
  } catch (e) {
    console.error('[push] hapus langganan:', e.message);
    res.status(500).json({ message: 'Gagal mematikan notifikasi.' });
  }
});

// Kirim notifikasi uji ke semua perangkat milik user ini.
router.post('/tes', protect, async (req, res) => {
  try {
    const n = await kirimPush(req.user.id, {
      title: 'Notifikasi AutoVision aktif',
      body: 'Mulai sekarang kabar booking, inspeksi, dan pesan baru akan muncul di sini.',
      url: '/',
      tag: 'tes-notifikasi',
      paksa: true,
    });
    if (n === 0) return res.status(404).json({ message: 'Belum ada perangkat yang mengaktifkan notifikasi.' });
    res.json({ message: `Notifikasi uji dikirim ke ${n} perangkat.` });
  } catch (e) {
    console.error('[push] tes:', e.message);
    res.status(500).json({ message: 'Gagal mengirim notifikasi uji.' });
  }
});

module.exports = router;
