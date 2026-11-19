// Batas waktu pembayaran booking.
// Booking harus lunas paling lambat BATAS_BAYAR_MENIT setelah dibuat. Bila jadwal inspeksi
// lebih dulu tiba (hanya mungkin di Mode Sandbox yang mengizinkan booking hari yang sama),
// batasnya adalah waktu jadwal tersebut. Booking yang lewat batas dibatalkan otomatis oleh
// utils/paymentExpiryScheduler.js.
const BATAS_BAYAR_MENIT = 120; // 2 jam

// Ekspresi SQL batas bayar untuk tabel bookings dengan alias `a`.
// Hasilnya DATETIME (dibaca sebagai teks 'YYYY-MM-DD HH:MM:SS' karena dateStrings).
const sqlBatasBayar = (a = 'b') =>
  `LEAST(DATE_ADD(${a}.created_at, INTERVAL ${BATAS_BAYAR_MENIT} MINUTE), TIMESTAMP(${a}.scheduled_date, ${a}.scheduled_time))`;

// Waktu dalam format yang diminta Midtrans untuk expiry.start_time: 'YYYY-MM-DD HH:mm:ss +0700'.
function waktuMidtrans(tanggal = new Date()) {
  const b = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(tanggal).map((p) => [p.type, p.value])
  );
  return `${b.year}-${b.month}-${b.day} ${b.hour}:${b.minute}:${b.second} +0700`;
}

// Jam batas bayar untuk booking yang baru dibuat sekarang, mis. "03:42".
function jamBatasBayarBaru(sekarang = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(sekarang.getTime() + BATAS_BAYAR_MENIT * 60000));
}

module.exports = { BATAS_BAYAR_MENIT, sqlBatasBayar, waktuMidtrans, jamBatasBayarBaru };
