const db = require('../config/db');
const { sendEmail, emailTemplate, jadwalEmail, linkWeb } = require('./sendEmail');

let sapaanInspektor = async () => {};
try { ({ sapaanInspektor } = require('./autoChat')); } catch (e) { /* chat otomatis opsional */ }

// ─────────────────────────────────────────────────────────────────────────────
// Penugasan inspektor oleh admin beserta pemberitahuannya:
//  - inspektor: notifikasi + email "Tugas Inspeksi Baru" untuk diterima/ditolak;
//  - customer : notifikasi + email bahwa inspektor sudah ditugaskan;
//  - sapaan chat otomatis dari inspektor kepada customer.
// Dipakai tombol Tugaskan (assignInspector) dan form Edit booking (updateBookingAdmin).
// ─────────────────────────────────────────────────────────────────────────────

async function beriTahu(userId, judul, pesan, tipe, bookingId) {
  await db.execute(
    'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
    [userId, judul, pesan, tipe, bookingId]
  );
}
async function kirimEmailAman(to, subject, isi) {
  if (!to) return;
  try { await sendEmail({ to, subject, html: emailTemplate(isi) }); } catch (e) { console.error('[penugasan] email:', e.message); }
}

/** Notifikasi + email kepada inspektor yang baru ditugaskan. */
async function beriTahuTugasBaru(bookingId, inspectorId) {
  const [[bk]] = await db.execute(
    `SELECT b.booking_number, b.scheduled_date, b.scheduled_time, b.address, c.name AS city_name,
            ins.name, ins.email
       FROM bookings b
       LEFT JOIN cities c ON c.id = b.city_id
       JOIN users ins ON ins.id = ?
      WHERE b.id = ?`,
    [inspectorId, bookingId]
  );
  if (!bk) return;
  await beriTahu(inspectorId, 'Tugas Inspeksi Baru',
    `Anda mendapat tugas inspeksi ${bk.booking_number}. Silakan Terima atau Tolak tugas ini.`,
    'new_assignment', bookingId);
  await kirimEmailAman(bk.email, `Tugas Inspeksi Baru — ${bk.booking_number}`, {
    title: 'Tugas Inspeksi Baru',
    name: bk.name,
    lines: ['Anda ditugaskan oleh admin untuk inspeksi berikut.'],
    info: [
      ['Nomor booking', bk.booking_number],
      ['Jadwal inspeksi', jadwalEmail(bk.scheduled_date, bk.scheduled_time)],
      ['Lokasi', [bk.city_name, bk.address].filter(Boolean).join(' — ') || '-'],
    ],
    button: { label: 'Terima atau Tolak Tugas', url: linkWeb('/inspector/bookings') },
    afterLines: ['Mohon segera terima atau tolak tugas ini agar admin dapat menugaskan inspektor lain bila Anda berhalangan.'],
  });
}

/**
 * Pemberitahuan ke customer bahwa inspektor sudah ditugaskan: notifikasi di
 * website + email berisi nama inspektor, jadwal, dan lokasi.
 */
async function kabarCustomerInspektor(bookingId) {
  const [[bk]] = await db.execute(
    `SELECT b.booking_number, b.customer_id, b.scheduled_date, b.scheduled_time, b.address,
            cu.name AS customer_name, cu.email AS customer_email, c.name AS city_name, ins.name AS inspector_name
       FROM bookings b
       JOIN users cu ON cu.id = b.customer_id
       LEFT JOIN cities c ON c.id = b.city_id
       LEFT JOIN users ins ON ins.id = b.inspector_id
      WHERE b.id = ?`,
    [bookingId]
  );
  if (!bk) return;
  await beriTahu(bk.customer_id, 'Inspektor Sedang Dikonfirmasi',
    `Inspektor telah ditugaskan untuk booking ${bk.booking_number} dan sedang mengonfirmasi tugas.`,
    'booking_update', bookingId);
  await kirimEmailAman(bk.customer_email, `Inspektor Ditugaskan — Booking ${bk.booking_number}`, {
    title: 'Inspektor Telah Ditugaskan',
    name: bk.customer_name,
    lines: ['Inspektor telah ditugaskan untuk booking Anda dan sedang mengonfirmasi jadwalnya.'],
    info: [
      ['Nomor booking', bk.booking_number],
      ['Inspektor', bk.inspector_name || '-'],
      ['Jadwal inspeksi', jadwalEmail(bk.scheduled_date, bk.scheduled_time)],
      ['Lokasi', [bk.city_name, bk.address].filter(Boolean).join(' — ') || '-'],
    ],
    button: { label: 'Lihat Detail Booking', url: linkWeb(`/customer/booking/${bookingId}`) },
    afterLines: [
      'Anda akan menerima email lagi begitu inspektor menerima tugas. Inspektor juga dapat menghubungi Anda melalui fitur chat di website.',
      'Mohon pastikan kendaraan dan dokumennya (STNK/BPKB) tersedia di lokasi sesuai jadwal.',
    ],
  });
}

/** Tombol Tugaskan: simpan penugasan lalu kirim seluruh pemberitahuannya. */
async function tugaskanInspektor(bookingId, inspectorId) {
  await db.execute(
    'UPDATE bookings SET inspector_id = ?, inspector_accepted = 0 WHERE id = ?',
    [inspectorId, bookingId]
  );
  await beriTahuTugasBaru(bookingId, inspectorId);
  await sapaanInspektor(bookingId, inspectorId);
  await kabarCustomerInspektor(bookingId);
}

/**
 * Penugasan lewat form Edit booking (updateBookingAdmin): penyimpanan & sapaan
 * chat sudah dilakukan di sana; di sini hanya pemberitahuan.
 */
async function kabarPenugasanManual(bookingId, inspectorId) {
  await beriTahuTugasBaru(bookingId, inspectorId);
  await kabarCustomerInspektor(bookingId);
}

module.exports = { tugaskanInspektor, kabarPenugasanManual, beriTahuTugasBaru, kabarCustomerInspektor };
