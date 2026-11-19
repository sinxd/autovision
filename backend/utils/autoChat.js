const db = require('../config/db');
const { teruskanPesanChat } = require('./realtime');

// ─────────────────────────────────────────────────────────────────────────────
// Pesan chat otomatis.
// Dipakai agar percakapan tidak diawali dari ruang kosong: begitu inspektor
// ditugaskan, customer langsung menerima sapaan berisi rincian jadwal; dan bila
// customer menghubungi admin di luar jam kerja, ia langsung memperoleh
// jawaban sementara.
// ─────────────────────────────────────────────────────────────────────────────

// Jam operasional layanan (WIB). Disamakan dengan aturan jadwal inspeksi.
const JAM_BUKA = 8;
const JAM_TUTUP = 17;

// Waktu Indonesia Barat = UTC+7. Server bisa saja memakai zona waktu lain,
// karena itu perhitungan dilakukan secara eksplisit, bukan dari waktu lokal.
function waktuWIB(d = new Date()) {
  return new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000);
}

function diLuarJamKerja(d = new Date()) {
  const w = waktuWIB(d);
  const hari = w.getDay();          // 0 = Minggu, 6 = Sabtu
  const jam = w.getHours();
  if (hari === 0) return true;      // Minggu libur
  return jam < JAM_BUKA || jam >= JAM_TUTUP;
}

function keteranganJamKerja() {
  return `Senin–Sabtu, ${String(JAM_BUKA).padStart(2, '0')}.00–${String(JAM_TUTUP).padStart(2, '0')}.00 WIB`;
}

// Menyimpan satu pesan chat beserta notifikasi untuk penerimanya.
// Kegagalan di sini tidak boleh menggagalkan proses utama (mis. penugasan),
// sehingga seluruh galat hanya dicatat.
async function kirimPesanOtomatis(senderId, receiverId, message, bookingId = null) {
  if (!senderId || !receiverId || Number(senderId) === Number(receiverId)) return;
  try {
    const [hasil] = await db.execute(
      'INSERT INTO chats (sender_id, receiver_id, message, booking_id) VALUES (?, ?, ?, ?)',
      [senderId, receiverId, message, bookingId]
    );
    await teruskanPesanChat(hasil.insertId);
    const [pengirim] = await db.execute('SELECT name FROM users WHERE id = ?', [senderId]);
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
      [receiverId, 'Pesan Baru',
       `${pengirim[0]?.name || 'Tim AutoVision'} mengirim pesan kepada Anda.`,
       'info', bookingId]
    );
  } catch (e) {
    console.error('[autoChat] gagal mengirim pesan otomatis:', e.message);
  }
}

// Sapaan pembuka dari inspektor kepada customer setelah penugasan.
async function sapaanInspektor(bookingId, inspectorId) {
  try {
    const [rows] = await db.execute(
      `SELECT b.customer_id, b.booking_number, b.scheduled_date, b.scheduled_time,
              b.address, u.name AS inspector_name, vcat.name AS category_name
       FROM bookings b
       JOIN users u ON u.id = ?
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       WHERE b.id = ?`,
      [inspectorId, bookingId]
    );
    if (rows.length === 0) return;
    const b = rows[0];

    // Hindari sapaan ganda bila inspektor yang sama ditugaskan ulang.
    const [pernah] = await db.execute(
      'SELECT id FROM chats WHERE booking_id = ? AND sender_id = ? AND receiver_id = ? LIMIT 1',
      [bookingId, inspectorId, b.customer_id]
    );
    if (pernah.length > 0) return;

    const tgl = b.scheduled_date
      ? new Date(b.scheduled_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : '-';
    const jam = String(b.scheduled_time || '').substring(0, 5);

    const pesan =
      `Halo, saya ${b.inspector_name}, inspektor yang ditugaskan untuk pemesanan ${b.booking_number}.\n\n` +
      `Rencana inspeksi:\n` +
      `• Jadwal: ${tgl}${jam ? `, pukul ${jam} WIB` : ''}\n` +
      (b.category_name ? `• Paket: ${b.category_name}\n` : '') +
      (b.address ? `• Lokasi: ${b.address}\n` : '') +
      `\nMohon pastikan kendaraan dalam keadaan tidak terkunci dan kunci tersedia saat saya tiba. ` +
      `Bila ada perubahan lokasi, akses masuk, atau hal lain yang perlu saya ketahui, silakan sampaikan lewat percakapan ini. Terima kasih.`;

    await kirimPesanOtomatis(inspectorId, b.customer_id, pesan, bookingId);
  } catch (e) {
    console.error('[autoChat] sapaanInspektor:', e.message);
  }
}

// Balasan otomatis admin ketika dihubungi di luar jam kerja.
// Hanya dikirim sekali dalam rentang waktu tertentu agar tidak membanjiri.
const JEDA_BALASAN_JAM = 6;
async function balasanDiLuarJamKerja(adminId, customerId, bookingId = null) {
  try {
    const [terakhir] = await db.execute(
      `SELECT created_at FROM chats
       WHERE sender_id = ? AND receiver_id = ?
       ORDER BY created_at DESC LIMIT 1`,
      [adminId, customerId]
    );
    if (terakhir.length > 0) {
      const selisihJam = (Date.now() - new Date(terakhir[0].created_at).getTime()) / 3600000;
      if (selisihJam < JEDA_BALASAN_JAM) return;
    }

    const pesan =
      `Terima kasih telah menghubungi AutoVision. Pesan Anda kami terima di luar jam operasional ` +
      `(${keteranganJamKerja()}), sehingga akan kami balas pada jam kerja berikutnya.\n\n` +
      `Bila menyangkut jadwal inspeksi yang sudah dekat, Anda juga dapat menyampaikannya langsung ` +
      `kepada inspektor yang bertugas melalui percakapan pada pemesanan terkait.`;

    await kirimPesanOtomatis(adminId, customerId, pesan, bookingId);
  } catch (e) {
    console.error('[autoChat] balasanDiLuarJamKerja:', e.message);
  }
}

module.exports = {
  kirimPesanOtomatis,
  sapaanInspektor,
  balasanDiLuarJamKerja,
  diLuarJamKerja,
  keteranganJamKerja,
};
