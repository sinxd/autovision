const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const { isSandbox, lupakanPenguji } = require('../utils/sandbox');
const { logActivity } = require('../utils/activityLog');

// Alat bantu uji coba yang HANYA berfungsi saat mode sandbox menyala (utils/sandbox.js).
const UPLOADS = path.join(__dirname, '..', 'uploads');
const POLA_FILE = /\/uploads\/([A-Za-z0-9._-]+)/g;

// Nama file upload yang masih disebut di data mana pun (semua kolom teks semua tabel).
async function fileMasihDipakai(namaFile) {
  if (namaFile.length === 0) return new Set();
  const [kolom] = await db.query(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND DATA_TYPE IN ('char','varchar','tinytext','text','mediumtext','longtext','json')`
  );
  const perTabel = {};
  kolom.forEach((k) => { (perTabel[k.t] = perTabel[k.t] || []).push(`\`${k.c}\``); });
  const dipakai = new Set();
  for (const [tabel, cols] of Object.entries(perTabel)) {
    const gabung = `CONCAT_WS(' ', ${cols.join(', ')})`;
    const [rows] = await db.query(`SELECT ${gabung} AS isi FROM \`${tabel}\` WHERE ${gabung} LIKE '%/uploads/%'`);
    for (const r of rows) for (const f of namaFile) if (String(r.isi).includes(f)) dipakai.add(f);
  }
  return dipakai;
}

// @desc    Hapus satu booking beserta hasil inspeksi, foto, pembayaran, refund,
//          ulasan, saldo inspektor, dan notifikasinya. Hanya saat mode sandbox.
//          Riwayat chat tetap ada, hanya kaitannya dengan booking dilepas.
// @route   DELETE /api/admin/bookings/:id
// @access  Private (Admin)
const hapusBookingSandbox = async (req, res) => {
  if (!(await isSandbox())) {
    return res.status(403).json({ message: 'Booking hanya bisa dihapus saat mode sandbox menyala.' });
  }
  const id = Number(req.params.id);
  const conn = await db.getConnection();
  let bk;
  let kandidat = [];
  try {
    const [[booking]] = await conn.query('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!booking) return res.status(404).json({ message: 'Booking tidak ditemukan.' });
    bk = booking;
    const [ins] = await conn.query('SELECT * FROM inspections WHERE booking_id = ?', [id]);
    const [rf] = await conn.query('SELECT * FROM refunds WHERE booking_id = ?', [id]);
    const [wt] = await conn.query('SELECT * FROM wallet_transactions WHERE booking_id = ?', [id]);
    // Foto milik booking ini (foto inspeksi, Samsat, bukti transfer refund, dll.)
    const teks = JSON.stringify([booking, ins, rf, wt]);
    kandidat = [...new Set([...teks.matchAll(POLA_FILE)].map((m) => m[1]))];

    await conn.beginTransaction();
    await conn.query('DELETE FROM notifications WHERE booking_id = ?', [id]);
    await conn.query('UPDATE chats SET booking_id = NULL WHERE booking_id = ?', [id]);
    await conn.query('DELETE FROM inspector_reviews WHERE booking_id = ?', [id]);
    await conn.query('DELETE FROM wallet_transactions WHERE booking_id = ?', [id]);
    await conn.query('DELETE FROM refunds WHERE booking_id = ?', [id]);
    await conn.query('DELETE FROM inspections WHERE booking_id = ?', [id]);
    await conn.query('DELETE FROM bookings WHERE id = ?', [id]);
    await conn.commit();
  } catch (e) {
    await conn.rollback().catch(() => {});
    console.error('[sandbox] hapus booking:', e.message);
    return res.status(500).json({ message: 'Gagal menghapus booking. Tidak ada data yang berubah.' });
  } finally {
    conn.release();
  }

  // Hapus file foto yang tidak lagi dipakai data lain (mis. gambar diagram bodi tetap aman).
  let terhapus = 0;
  try {
    const dipakai = await fileMasihDipakai(kandidat);
    for (const f of kandidat) {
      if (dipakai.has(f)) continue;
      try { fs.unlinkSync(path.join(UPLOADS, f)); terhapus += 1; } catch { /* file sudah tidak ada */ }
    }
  } catch (e) {
    console.error('[sandbox] hapus foto booking:', e.message);
  }

  await logActivity(req.user?.id, 'Menghapus Booking (Sandbox)',
    `${bk.booking_number || `#${id}`} beserta inspeksi & datanya dihapus (${terhapus} foto).`);
  res.json({ message: `Booking ${bk.booking_number || `#${id}`} berhasil dihapus.`, foto_terhapus: terhapus });
};

// @desc    Tandai / lepas "Akun penguji" (hanya akun penguji yang mendapat kelonggaran
//          mode sandbox). Admin selalu terhitung penguji, jadi tidak perlu ditandai.
// @route   PUT /api/admin/users/:id/penguji   { aktif: true|false }
// @access  Private (Admin)
const aturPenguji = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const aktif = req.body.aktif === true || req.body.aktif === 'true' || req.body.aktif === 1;
    const [[u]] = await db.execute('SELECT id, name, role FROM users WHERE id = ?', [id]);
    if (!u) return res.status(404).json({ message: 'User tidak ditemukan.' });
    if (u.role === 'admin') return res.status(400).json({ message: 'Admin selalu terhitung akun penguji.' });
    await db.execute('UPDATE users SET is_tester = ? WHERE id = ?', [aktif ? 1 : 0, id]);
    lupakanPenguji(id);
    await logActivity(req.user?.id, aktif ? 'Menandai Akun Penguji' : 'Melepas Akun Penguji',
      `${u.name} (${u.role}) ${aktif ? 'kini akun penguji' : 'bukan lagi akun penguji'}.`);
    res.json({
      is_tester: aktif ? 1 : 0,
      message: aktif ? `${u.name} sekarang akun penguji.` : `${u.name} bukan lagi akun penguji.`,
    });
  } catch (e) {
    console.error('[sandbox] atur penguji:', e.message);
    res.status(500).json({ message: 'Gagal mengubah status akun penguji.' });
  }
};

module.exports = { hapusBookingSandbox, aturPenguji };
