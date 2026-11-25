// ─────────────────────────────────────────────────────────────────────────────
// Pengirim notifikasi push (26 Nov 2026).
//
// Setiap 10 detik, notifikasi baru (tabel notifications) dan pesan chat baru
// (tabel chats) yang belum dikirim sebagai push diteruskan ke browser penerimanya
// lewat utils/webPush.js. Dengan cara ini semua notifikasi yang sudah ada di
// website ikut terkirim sebagai push tanpa mengubah setiap controller.
// Hanya data 10 menit terakhir yang diproses, sehingga notifikasi lama tidak
// dikirim ulang saat fitur ini pertama kali dinyalakan.
// ─────────────────────────────────────────────────────────────────────────────
const db = require('../config/db');
const { pushAktif, kirimPush, tujuanNotifikasi } = require('./webPush');

const INTERVAL_MS = 10 * 1000;
const JENDELA_MENIT = 10;
let berjalan = false;

const ringkas = (t, n = 140) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};
const halamanChat = (role) => (role === 'admin' ? '/admin/chat' : role === 'inspector' ? '/inspector/chat' : '/customer/chat');

async function kirimAntrean() {
  if (berjalan || !pushAktif()) return;
  berjalan = true;
  try {
    // 1. Notifikasi website
    const [notif] = await db.execute(
      `SELECT n.id, n.user_id, n.title, n.message, n.type, n.booking_id, u.role
         FROM notifications n JOIN users u ON u.id = n.user_id
        WHERE n.pushed_at IS NULL AND n.created_at >= NOW() - INTERVAL ${JENDELA_MENIT} MINUTE
          AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = n.user_id)
        ORDER BY n.id LIMIT 100`
    );
    if (notif.length > 0) {
      // Tandai dulu agar tidak terkirim dua kali bila pengiriman lambat
      await db.query('UPDATE notifications SET pushed_at = NOW() WHERE id IN (?)', [notif.map((n) => n.id)]);
      for (const n of notif) {
        await kirimPush(n.user_id, {
          title: ringkas(n.title, 80) || 'AutoVision',
          body: ringkas(n.message),
          url: tujuanNotifikasi(n.role, n),
          tag: `notif-${n.id}`,
        });
      }
    }

    // 2. Pesan chat baru
    const [pesan] = await db.execute(
      `SELECT c.id, c.sender_id, c.receiver_id, c.message, s.name AS pengirim, r.role
         FROM chats c
         JOIN users s ON s.id = c.sender_id
         JOIN users r ON r.id = c.receiver_id
        WHERE c.pushed_at IS NULL AND c.created_at >= NOW() - INTERVAL ${JENDELA_MENIT} MINUTE
          AND c.sender_id <> c.receiver_id
          AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = c.receiver_id)
        ORDER BY c.id LIMIT 100`
    );
    if (pesan.length > 0) {
      await db.query('UPDATE chats SET pushed_at = NOW() WHERE id IN (?)', [pesan.map((p) => p.id)]);
      for (const p of pesan) {
        await kirimPush(p.receiver_id, {
          title: `Pesan baru dari ${ringkas(p.pengirim, 40)}`,
          body: ringkas(p.message),
          url: halamanChat(p.role),
          tag: `chat-${p.sender_id}`, // pesan beruntun dari orang yang sama digabung
        });
      }
    }
  } catch (e) {
    console.error('[push] antrean:', e.message);
  } finally {
    berjalan = false;
  }
}

function startPushScheduler() {
  if (!pushAktif()) {
    console.log('[push] Notifikasi push nonaktif (kunci VAPID belum diisi di .env).');
    return;
  }
  setInterval(kirimAntrean, INTERVAL_MS);
  console.log('Push notification scheduler aktif (cek tiap 10 detik).');
}

module.exports = { startPushScheduler, kirimAntrean };
