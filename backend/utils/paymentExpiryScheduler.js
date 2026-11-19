const db = require('../config/db');
const midtransClient = require('midtrans-client');
const { sendEmail, emailTemplate, linkWeb } = require('./sendEmail');
const { BATAS_BAYAR_MENIT, sqlBatasBayar } = require('./batasBayar');

// Pembatalan otomatis booking yang belum dibayar sampai batas waktu pembayaran
// (lihat utils/batasBayar.js). Berjalan berkala memakai setInterval.
const INTERVAL_MS = 5 * 60 * 1000; // cek tiap 5 menit

const snap = () => new midtransClient.Snap({
  isProduction: false,
  serverKey: process.env.MIDTRANS_SERVER_KEY,
  clientKey: process.env.MIDTRANS_CLIENT_KEY,
});

// Sebelum membatalkan, tanyakan status terakhir ke Midtrans. Bila ternyata sudah
// dibayar (mis. notifikasi Midtrans terlambat), status diperbarui dan booking tidak dibatalkan.
// Hasil: true = sudah dibayar, false = belum dibayar, null = status belum bisa dipastikan.
async function sudahDibayarDiMidtrans(orderId) {
  if (!orderId) return false;
  try {
    const r = await snap().transaction.status(orderId);
    if (['capture', 'settlement'].includes(r.transaction_status)) {
      // pakai alur yang sama dengan tombol "Cek Status Pembayaran" (notifikasi, dsb.)
      const { applyPaymentStatus } = require('../controllers/paymentController');
      await applyPaymentStatus(orderId, r.transaction_status, r.fraud_status,
        { paymentType: r.payment_type, transactionId: r.transaction_id });
      return true;
    }
    if (r.transaction_status === 'pending') {
      // tutup VA/QRIS yang masih terbuka agar tidak bisa dibayar setelah booking batal
      try { await snap().transaction.expire(orderId); } catch (e) { /* sudah kedaluwarsa */ }
    }
  } catch (e) {
    // 404: pelanggan belum pernah memilih metode bayar -> belum bayar.
    // Gangguan koneksi/server Midtrans -> belum pasti, coba lagi pada pemeriksaan berikutnya.
    if (Number(e && e.httpStatusCode) === 404) return false;
    console.error('[payment expiry] cek Midtrans', orderId, e.message);
    return null;
  }
  return false;
}

async function runPaymentExpiryCheck() {
  try {
    const [rows] = await db.execute(
      `SELECT b.id, b.booking_number, b.customer_id, b.status, b.midtrans_order_id
         FROM bookings b
        WHERE b.status NOT IN ('cancelled', 'completed')
          AND b.payment_status NOT IN ('paid', 'refund_pending')
          AND NOW() > ${sqlBatasBayar('b')}`
    );
    for (const b of rows) {
      if ((await sudahDibayarDiMidtrans(b.midtrans_order_id)) !== false) continue;

      // Bersyarat: hanya membatalkan bila status belum berubah sejak dibaca.
      const [upd] = await db.execute(
        `UPDATE bookings
            SET status = 'cancelled',
                payment_status = CASE WHEN payment_status = 'pending' THEN 'expired' ELSE payment_status END
          WHERE id = ? AND status = ? AND payment_status NOT IN ('paid', 'refund_pending')`,
        [b.id, b.status]
      );
      if (upd.affectedRows === 0) continue;

      const pesan = `Booking ${b.booking_number} dibatalkan otomatis karena belum dibayar dalam ${BATAS_BAYAR_MENIT / 60} jam setelah dibuat. Silakan buat booking baru bila masih ingin melakukan inspeksi.`;
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [b.customer_id, 'Booking Dibatalkan Otomatis', pesan, 'warning', b.id]
      );
      try {
        const [[u]] = await db.execute('SELECT name, email FROM users WHERE id = ?', [b.customer_id]);
        if (u && u.email) {
          await sendEmail({
            to: u.email,
            subject: `Booking ${b.booking_number} Dibatalkan — AutoVision`,
            html: emailTemplate({
              title: 'Booking Dibatalkan Otomatis',
              name: u.name,
              lines: [
                `Pemesanan inspeksi Anda dibatalkan otomatis karena pembayaran belum diterima dalam ${BATAS_BAYAR_MENIT / 60} jam setelah booking dibuat.`,
              ],
              info: [
                ['Nomor booking', b.booking_number],
                ['Alasan', `Belum dibayar sampai batas waktu (${BATAS_BAYAR_MENIT / 60} jam)`],
              ],
              button: { label: 'Buat Booking Baru', url: linkWeb('/customer/booking/new') },
              afterLines: ['Tidak ada biaya yang ditagihkan. Anda dapat membuat pemesanan baru kapan saja melalui website AutoVision.'],
            }),
          });
        }
      } catch (e) {
        console.error('[payment expiry] email:', e.message);
      }
      console.log(`[payment expiry] ${b.booking_number} dibatalkan otomatis (lewat batas bayar).`);
    }
  } catch (e) {
    console.error('[payment expiry]', e.message);
  }
}

function startPaymentExpiryScheduler() {
  setTimeout(runPaymentExpiryCheck, 30 * 1000);
  setInterval(runPaymentExpiryCheck, INTERVAL_MS);
  console.log(`Payment expiry scheduler aktif (batas bayar ${BATAS_BAYAR_MENIT} menit, cek tiap 5 menit).`);
}

module.exports = { startPaymentExpiryScheduler, runPaymentExpiryCheck };
