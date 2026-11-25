// ─────────────────────────────────────────────────────────────────────────────
// Notifikasi push browser (Web Push) — 26 Nov 2026.
//
// Browser yang mengizinkan notifikasi mendaftarkan "langganan" (endpoint + kunci)
// ke tabel push_subscriptions. Server mengirim pesan terenkripsi ke endpoint itu
// memakai kunci VAPID di .env, sehingga notifikasi muncul walau tab AutoVision
// tertutup. Kunci VAPID:
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mis. mailto:halo.autovision@gmail.com)
// FAIL-SAFE: bila paket "web-push" belum terpasang atau kunci belum diisi, push
// dinonaktifkan tanpa membuat server error.
// ─────────────────────────────────────────────────────────────────────────────
const crypto = require('crypto');
const db = require('../config/db');

let webpush = null;
try {
  webpush = require('web-push');
} catch (e) {
  console.warn('[push] Paket "web-push" belum terinstall. Jalankan: npm install');
}

let siap = null; // null = belum dicek
function pushAktif() {
  if (siap !== null) return siap;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!webpush || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    siap = false;
    return siap;
  }
  try {
    webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:halo.autovision@gmail.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    siap = true;
  } catch (e) {
    console.error('[push] Kunci VAPID tidak valid:', e.message);
    siap = false;
  }
  return siap;
}

const kunciPublik = () => (pushAktif() ? process.env.VAPID_PUBLIC_KEY : null);
const hashEndpoint = (endpoint) => crypto.createHash('sha256').update(String(endpoint)).digest('hex');

// Simpan / pindahkan langganan ke user yang sedang login (satu browser = satu baris).
async function simpanLangganan(userId, langganan, userAgent) {
  const endpoint = langganan && langganan.endpoint;
  const p256dh = langganan && langganan.keys && langganan.keys.p256dh;
  const auth = langganan && langganan.keys && langganan.keys.auth;
  if (!endpoint || !/^https:\/\//.test(endpoint) || !p256dh || !auth) return false;
  await db.execute(
    `INSERT INTO push_subscriptions (user_id, endpoint, endpoint_hash, p256dh, auth, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), endpoint = VALUES(endpoint),
       p256dh = VALUES(p256dh), auth = VALUES(auth), user_agent = VALUES(user_agent)`,
    [userId, endpoint, hashEndpoint(endpoint), String(p256dh).slice(0, 255), String(auth).slice(0, 255),
      userAgent ? String(userAgent).slice(0, 255) : null]
  );
  return true;
}

async function hapusLangganan(userId, endpoint) {
  if (!endpoint) return;
  await db.execute('DELETE FROM push_subscriptions WHERE endpoint_hash = ? AND user_id = ?', [hashEndpoint(endpoint), userId]);
}

/**
 * Kirim push ke semua browser milik satu user.
 * @param {number} userId
 * @param {{title:string, body?:string, url?:string, tag?:string, paksa?:boolean}} isi
 *        paksa: tampilkan walau tab AutoVision sedang dibuka (mis. tes)
 * @returns {Promise<number>} jumlah browser yang berhasil dikirimi
 */
async function kirimPush(userId, isi) {
  if (!pushAktif() || !userId) return 0;
  const [subs] = await db.execute('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?', [userId]);
  if (subs.length === 0) return 0;
  const payload = JSON.stringify({
    title: String(isi.title || 'AutoVision').slice(0, 120),
    body: String(isi.body || '').slice(0, 300),
    url: isi.url || '/',
    tag: isi.tag || undefined,
    paksa: !!isi.paksa,
  });
  let berhasil = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
      berhasil += 1;
      await db.execute('UPDATE push_subscriptions SET last_used_at = NOW() WHERE id = ?', [s.id]);
    } catch (e) {
      // 404/410: langganan sudah tidak berlaku (izin dicabut / browser dihapus) -> buang
      if (e.statusCode === 404 || e.statusCode === 410) {
        await db.execute('DELETE FROM push_subscriptions WHERE id = ?', [s.id]).catch(() => {});
      } else {
        console.error('[push] gagal kirim:', e.statusCode || '', e.body || e.message);
      }
    }
  }
  return berhasil;
}

// Halaman tujuan saat notifikasi diklik (sama dengan lonceng notifikasi di website).
function tujuanNotifikasi(role, n) {
  const judul = String(n.title || '').toLowerCase();
  const jenis = String(n.type || '').toLowerCase();
  const bookingId = n.booking_id;
  if (judul.includes('pesan') || jenis === 'chat') {
    if (role === 'admin') return '/admin/chat';
    if (role === 'inspector') return '/inspector/chat';
    return '/customer/chat';
  }
  if (role === 'admin') return '/admin/bookings';
  if (role === 'inspector') {
    if (bookingId && (judul.includes('mulai') || judul.includes('inspeksi ditolak'))) return `/inspector/inspection/${bookingId}`;
    return '/inspector/bookings';
  }
  if (judul.includes('laporan') && bookingId) return `/customer/booking/${bookingId}/report`;
  return bookingId ? `/customer/booking/${bookingId}` : '/customer/booking';
}

module.exports = { pushAktif, kunciPublik, simpanLangganan, hapusLangganan, kirimPush, tujuanNotifikasi };
