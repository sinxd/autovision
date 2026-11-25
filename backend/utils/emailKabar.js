// Email pemberitahuan alur booking yang sebelumnya hanya berupa notifikasi di
// website (26 Nov 2026). Semua fungsi aman dipanggil tanpa ditunggu: kegagalan
// hanya dicatat di log dan tidak menggagalkan proses utama.
const db = require('../config/db');
const { sendEmail, emailTemplate, jadwalEmail, linkWeb, esc } = require('./sendEmail');
const { kirimKeAdmin } = require('./emailAdmin');

async function kirim(to, subject, isi) {
  if (!to) return;
  try {
    await sendEmail({ to, subject: `${subject} — AutoVision`, html: emailTemplate(isi) });
  } catch (e) {
    console.error('[email kabar]', e.message);
  }
}

async function ambil(bookingId) {
  const [[b]] = await db.execute(
    `SELECT b.id, b.booking_number, b.status, b.scheduled_date, b.scheduled_time, b.address,
            b.pending_date, b.pending_time, b.reschedule_reason,
            c.name AS kota, vc.name AS paket,
            cu.name AS customer_name, cu.email AS customer_email, cu.phone AS customer_phone,
            ins.id AS inspector_id, ins.name AS inspector_name, ins.email AS inspector_email, ins.phone AS inspector_phone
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
const jadwal = (b) => jadwalEmail(b.scheduled_date, b.scheduled_time);
const linkCustomer = (b) => linkWeb(`/customer/booking/${b.id}`);
const linkAdmin = (b) => linkWeb(`/admin/bookings/${b.id}`);

// ─── Customer ────────────────────────────────────────────────────────────

/** Inspektor menerima tugas -> jadwal pasti. */
async function jadwalTerkonfirmasi(bookingId) {
  const b = await ambil(bookingId);
  if (!b) return;
  return kirim(b.customer_email, `Jadwal Inspeksi Terkonfirmasi — ${b.booking_number}`, {
    title: 'Jadwal Inspeksi Terkonfirmasi',
    name: b.customer_name,
    lines: ['Inspektor telah menerima tugas inspeksi Anda. Jadwal berikut sudah pasti.'],
    info: [
      ['Nomor booking', b.booking_number],
      ['Inspektor', b.inspector_name || '-'],
      ['Jadwal inspeksi', jadwal(b)],
      ['Lokasi', lokasi(b)],
    ],
    button: { label: 'Lihat Detail Booking', url: linkCustomer(b) },
    afterLines: ['Mohon pastikan kendaraan beserta STNK/BPKB tersedia di lokasi sesuai jadwal. Anda dapat menghubungi inspektor melalui fitur chat.'],
  });
}

/** Inspektor memulai inspeksi. */
async function inspeksiDimulai(bookingId) {
  const b = await ambil(bookingId);
  if (!b) return;
  return kirim(b.customer_email, `Inspeksi Dimulai — ${b.booking_number}`, {
    title: 'Inspeksi Sedang Berlangsung',
    name: b.customer_name,
    lines: [`${esc(b.inspector_name || 'Inspektor')} telah memulai inspeksi kendaraan Anda.`],
    info: [['Nomor booking', b.booking_number], ['Inspektor', b.inspector_name || '-']],
    button: { label: 'Lihat Detail Booking', url: linkCustomer(b) },
    afterLines: ['Laporan akan diperiksa admin terlebih dahulu. Anda akan menerima email lagi begitu laporan siap dilihat.'],
  });
}

/** Admin mengusulkan jadwal baru -> customer perlu menyetujui atau menolak. */
async function usulanJadwalUlang(bookingId) {
  const b = await ambil(bookingId);
  if (!b) return;
  return kirim(b.customer_email, `Usulan Jadwal Baru — ${b.booking_number}`, {
    title: 'Usulan Jadwal Baru',
    name: b.customer_name,
    lines: ['Admin AutoVision mengusulkan jadwal baru untuk inspeksi Anda. Mohon setujui atau tolak usulan ini melalui halaman detail booking.'],
    info: [
      ['Nomor booking', b.booking_number],
      ['Jadwal semula', jadwal(b)],
      ['Usulan jadwal baru', b.pending_date ? jadwalEmail(b.pending_date, b.pending_time) : '-'],
      ...(b.reschedule_reason ? [['Alasan', b.reschedule_reason]] : []),
    ],
    button: { label: 'Setujui atau Tolak', url: linkCustomer(b) },
  });
}

// ─── Admin & customer: kendala ───────────────────────────────────────────

/** Inspektor melaporkan kendala -> booking perlu dijadwalkan ulang. */
async function kendalaDilaporkan(bookingId, alasan) {
  const b = await ambil(bookingId);
  if (!b) return;
  await kirim(b.customer_email, `Inspeksi Tertunda — ${b.booking_number}`, {
    title: 'Inspeksi Tertunda',
    name: b.customer_name,
    lines: ['Inspeksi Anda tertunda karena ada kendala di lapangan. Admin akan mengusulkan jadwal baru melalui website.'],
    info: [['Nomor booking', b.booking_number], ['Jadwal semula', jadwal(b)], ['Keterangan', alasan || '-']],
    button: { label: 'Lihat Detail Booking', url: linkCustomer(b) },
  });
  await kirimKeAdmin(`Inspektor Melaporkan Kendala — ${b.booking_number}`, {
    title: 'Inspeksi Terkendala',
    lines: [`${esc(b.inspector_name || 'Inspektor')} melaporkan kendala. Usulkan jadwal baru kepada customer atau batalkan booking.`],
    info: [
      ['Nomor booking', b.booking_number],
      ['Customer', b.customer_name],
      ['Jadwal semula', jadwal(b)],
      ['Kendala', alasan || '-'],
    ],
    button: { label: 'Buka Booking', url: linkAdmin(b) },
  });
}

// ─── Admin ───────────────────────────────────────────────────────────────

/** Inspektor menolak tugas (dipanggil setelah inspector_id dilepas). */
async function tugasDitolak(bookingId, inspectorId) {
  const b = await ambil(bookingId);
  if (!b) return;
  const [[ins]] = await db.execute('SELECT name FROM users WHERE id = ?', [inspectorId]);
  const namaInspektor = ins?.name;
  return kirimKeAdmin(`Inspektor Menolak Tugas — ${b.booking_number}`, {
    title: 'Tugas Ditolak Inspektor',
    lines: [`${esc(namaInspektor || 'Inspektor')} menolak tugas inspeksi berikut. Tugaskan inspektor lain; bila belum ditugaskan dalam 24 jam, sistem menugaskan otomatis.`],
    info: [['Nomor booking', b.booking_number], ['Jadwal inspeksi', jadwal(b)], ['Lokasi', lokasi(b)]],
    button: { label: 'Tugaskan Inspektor', url: linkAdmin(b) },
  });
}

/** Customer menyetujui / menolak usulan jadwal ulang. */
async function jadwalUlangDijawab(bookingId, setuju, alasan) {
  const b = await ambil(bookingId);
  if (!b) return;
  if (setuju) {
    await kirimKeAdmin(`Jadwal Ulang Disetujui — ${b.booking_number}`, {
      title: 'Jadwal Ulang Disetujui',
      lines: ['Customer menyetujui jadwal baru berikut.'],
      info: [['Nomor booking', b.booking_number], ['Customer', b.customer_name], ['Jadwal baru', jadwal(b)]],
      button: { label: 'Buka Booking', url: linkAdmin(b) },
    });
    // Inspektor yang ditugaskan ikut dikabari perubahan jadwal.
    if (b.inspector_email) {
      await kirim(b.inspector_email, `Jadwal Inspeksi Berubah — ${b.booking_number}`, {
        title: 'Jadwal Inspeksi Berubah',
        name: b.inspector_name,
        lines: ['Jadwal tugas inspeksi Anda berubah sesuai persetujuan customer.'],
        info: [['Nomor booking', b.booking_number], ['Jadwal baru', jadwal(b)], ['Lokasi', lokasi(b)]],
        button: { label: 'Lihat Tugas', url: linkWeb('/inspector/bookings') },
      });
    }
    return;
  }
  return kirimKeAdmin(`Usulan Jadwal Ditolak — ${b.booking_number}`, {
    title: 'Usulan Jadwal Ditolak Customer',
    lines: ['Customer menolak usulan jadwal baru. Usulkan jadwal lain atau batalkan booking.'],
    info: [['Nomor booking', b.booking_number], ['Customer', b.customer_name], ['Alasan', alasan || '-']],
    button: { label: 'Buka Booking', url: linkAdmin(b) },
  });
}

// ─── Inspektor ───────────────────────────────────────────────────────────

/** Laporan dikembalikan admin untuk direvisi (batas 24 jam baru). */
async function revisiLaporan(bookingId, catatan, batasJam = 24) {
  const b = await ambil(bookingId);
  if (!b) return;
  return kirim(b.inspector_email, `Laporan Perlu Direvisi — ${b.booking_number}`, {
    title: 'Laporan Inspeksi Perlu Direvisi',
    name: b.inspector_name,
    lines: [`Admin mengembalikan laporan inspeksi berikut untuk diperbaiki. Kirim kembali dalam ${batasJam} jam.`],
    info: [['Nomor booking', b.booking_number], ['Catatan admin', catatan ? String(catatan).trim() : '-']],
    button: { label: 'Perbaiki Laporan', url: linkWeb(`/inspector/inspection/${b.id}`) },
  });
}

/** Booking yang ditugaskan kepada inspektor dibatalkan (oleh customer / admin). */
async function bookingDibatalkanKeInspektor(bookingId, inspectorId, oleh = 'customer') {
  const [[ins]] = await db.execute('SELECT name, email FROM users WHERE id = ?', [inspectorId]);
  const b = await ambil(bookingId);
  if (!b || !ins) return;
  return kirim(ins.email, `Tugas Dibatalkan — ${b.booking_number}`, {
    title: 'Tugas Inspeksi Dibatalkan',
    name: ins.name,
    lines: [`Booking berikut dibatalkan oleh ${oleh === 'admin' ? 'admin' : 'customer'}. Anda tidak perlu datang ke lokasi.`],
    info: [['Nomor booking', b.booking_number], ['Jadwal semula', jadwal(b)], ['Lokasi', lokasi(b)]],
    button: { label: 'Lihat Tugas', url: linkWeb('/inspector/bookings') },
  });
}

module.exports = {
  jadwalTerkonfirmasi, inspeksiDimulai, usulanJadwalUlang, kendalaDilaporkan,
  tugasDitolak, jadwalUlangDijawab, revisiLaporan, bookingDibatalkanKeInspektor,
};
