// Email untuk administrator (26 Nov 2026). Melengkapi notifikasi di website agar
// admin tetap tahu walau sedang tidak membuka dashboard:
//  - booking lunas yang perlu ditugaskan inspektor,
//  - laporan inspeksi masuk yang perlu diverifikasi,
//  - pengajuan pencairan saldo inspektor dan permintaan refund baru,
//  - booking yang belum mendapat inspektor (penugasan otomatis gagal / perlu jadwal ulang).
// Semua fungsi aman dipanggil tanpa ditunggu: kegagalan hanya dicatat di log.
const db = require('../config/db');
const { sendEmail, emailTemplate, jadwalEmail, rupiahEmail, linkWeb, esc } = require('./sendEmail');

async function kirimKeAdmin(subject, isi) {
  const [admins] = await db.execute(
    "SELECT name, email FROM users WHERE role = 'admin' AND is_active = 1 AND email IS NOT NULL AND email <> ''");
  for (const a of admins) {
    try {
      await sendEmail({ to: a.email, subject: `${subject} — AutoVision`, html: emailTemplate({ ...isi, name: a.name }) });
    } catch (e) {
      console.error('[email admin]', e.message);
    }
  }
}

async function ambilBooking(bookingId) {
  const [[b]] = await db.execute(
    `SELECT b.id, b.booking_number, b.status, b.scheduled_date, b.scheduled_time, b.address,
            COALESCE(b.inspection_price, vc.price) AS harga, vc.name AS paket, c.name AS kota,
            cu.name AS customer_name, cu.phone AS customer_phone, ins.name AS inspector_name
       FROM bookings b
       JOIN users cu ON cu.id = b.customer_id
       LEFT JOIN cities c ON c.id = b.city_id
       LEFT JOIN vehicle_categories vc ON vc.id = b.category_id
       LEFT JOIN users ins ON ins.id = b.inspector_id
      WHERE b.id = ?`,
    [bookingId]
  );
  return b;
}
const lokasi = (b) => [b.kota, b.address].filter(Boolean).join(' — ') || '-';

/** Booking baru lunas -> perlu ditugaskan (atau dibayar setelah dibatalkan -> perlu refund). */
async function bookingLunas(bookingId, { sandbox = false } = {}) {
  const b = await ambilBooking(bookingId);
  if (!b) return;
  const tanda = sandbox ? ' [SIMULASI SANDBOX]' : '';
  if (b.status === 'cancelled') {
    return kirimKeAdmin(`Booking Dibayar Setelah Dibatalkan — ${b.booking_number}${tanda}`, {
      title: 'Pembayaran Masuk untuk Booking Batal',
      lines: [`Booking <b>${b.booking_number}</b> atas nama ${esc(b.customer_name)} dibayar setelah dibatalkan. Periksa dan proses pengembalian dananya.`],
      info: [['Nomor booking', b.booking_number], ['Customer', b.customer_name], ['Nominal', rupiahEmail(b.harga)]],
      button: { label: 'Buka Booking', url: linkWeb(`/admin/bookings/${b.id}`) },
    });
  }
  return kirimKeAdmin(`Booking Baru Perlu Ditugaskan — ${b.booking_number}${tanda}`, {
    title: 'Booking Baru Perlu Ditugaskan',
    lines: ['Pembayaran booking berikut sudah lunas. Silakan tugaskan inspektor yang bertugas di kota tersebut.'],
    info: [
      ['Nomor booking', b.booking_number],
      ['Customer', `${b.customer_name}${b.customer_phone ? ` (${b.customer_phone})` : ''}`],
      ['Paket', b.paket || '-'],
      ['Jadwal inspeksi', jadwalEmail(b.scheduled_date, b.scheduled_time)],
      ['Lokasi', lokasi(b)],
      ['Nominal', rupiahEmail(b.harga)],
    ],
    button: { label: 'Tugaskan Inspektor', url: linkWeb(`/admin/bookings/${b.id}`) },
    afterLines: ['Bila belum ditugaskan dalam 24 jam (paling lambat 6 jam sebelum jadwal), sistem menugaskan inspektor yang tersedia secara otomatis.'],
  });
}

/** Inspektor mengirim laporan -> perlu diverifikasi admin. */
async function laporanMasuk(bookingId) {
  const b = await ambilBooking(bookingId);
  if (!b) return;
  const [[ins]] = await db.execute(
    `SELECT submitted_late, CONCAT_WS(' ', NULLIF(brand, ''), NULLIF(model, '')) AS kendaraan, plate_number
       FROM inspections WHERE booking_id = ?`, [bookingId]);
  return kirimKeAdmin(`Laporan Inspeksi Perlu Diverifikasi — ${b.booking_number}`, {
    title: 'Laporan Inspeksi Masuk',
    lines: [`${esc(b.inspector_name || 'Inspektor')} telah mengirim hasil inspeksi. Periksa laporannya sebelum diterbitkan ke customer.`],
    info: [
      ['Nomor booking', b.booking_number],
      ['Kendaraan', [ins?.kendaraan, ins?.plate_number && String(ins.plate_number).toUpperCase()].filter(Boolean).join(' · ') || b.paket || '-'],
      ['Customer', b.customer_name],
      ['Inspektor', b.inspector_name || '-'],
      ...(ins?.submitted_late ? [['Catatan', 'Dikirim melewati batas waktu 24 jam']] : []),
    ],
    button: { label: 'Verifikasi Laporan', url: linkWeb(`/admin/bookings/${b.id}/report`) },
  });
}

/** Inspektor mengajukan pencairan saldo. */
async function pencairanBaru(inspektor, nominal) {
  const [[r]] = await db.execute(
    'SELECT bank_name, bank_account_number, bank_account_name FROM users WHERE id = ?', [inspektor.id]);
  return kirimKeAdmin(`Pengajuan Pencairan Saldo — ${rupiahEmail(nominal)}`, {
    title: 'Pengajuan Pencairan Saldo',
    lines: [`${esc(inspektor.name)} mengajukan pencairan saldo. Transfer dana lalu unggah bukti transfernya di halaman Pencairan.`],
    info: [
      ['Inspektor', inspektor.name],
      ['Nominal', rupiahEmail(nominal)],
      ['Rekening tujuan', `${r?.bank_name || '-'} ${r?.bank_account_number || ''} a.n. ${r?.bank_account_name || '-'}`],
    ],
    button: { label: 'Buka Pencairan', url: linkWeb('/admin/claims') },
  });
}

/** Booking berbayar dibatalkan dan customer berhak atas refund. */
async function refundBaru(booking, nominal, persen) {
  return kirimKeAdmin(`Refund Perlu Diproses — ${booking.booking_number}`, {
    title: 'Permintaan Refund Baru',
    lines: [`Booking <b>${booking.booking_number}</b> dibatalkan. Dana perlu dikembalikan ke customer.`],
    info: [
      ['Nomor booking', booking.booking_number],
      ['Dana dikembalikan', `${rupiahEmail(nominal)} (${persen}%)`],
    ],
    button: { label: 'Buka Refund', url: linkWeb('/admin/refunds') },
  });
}

/** Penugasan otomatis tidak menemukan inspektor / booking perlu dijadwalkan ulang. */
async function tanpaInspektor(bookingId, judul, keterangan) {
  const b = await ambilBooking(bookingId);
  if (!b) return;
  return kirimKeAdmin(`${judul} — ${b.booking_number}`, {
    title: judul,
    lines: [esc(keterangan)],
    info: [
      ['Nomor booking', b.booking_number],
      ['Customer', b.customer_name],
      ['Jadwal inspeksi', jadwalEmail(b.scheduled_date, b.scheduled_time)],
      ['Lokasi', lokasi(b)],
    ],
    button: { label: 'Buka Booking', url: linkWeb(`/admin/bookings/${b.id}`) },
  });
}

module.exports = { kirimKeAdmin, bookingLunas, laporanMasuk, pencairanBaru, refundBaru, tanpaInspektor };
