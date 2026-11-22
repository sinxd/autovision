const db = require('../config/db');
const { sendEmail, emailTemplate, linkWeb } = require('./sendEmail');
const { formatTanggalJam } = require('./tanggal');
const { BATAS_INSPEKSI_JAM, PENGINGAT_SEBELUM_JAM, sqlSisaDetik } = require('./batasInspeksi');

// Pemantau batas waktu pengisian laporan inspeksi (lihat utils/batasInspeksi.js).
// Berjalan berkala, untuk setiap inspeksi yang masih dikerjakan:
//  1. sisa waktu <= 3 jam  -> pengingat ke inspektor (notifikasi + email), sekali.
//  2. batas terlewati      -> pemberitahuan ke inspektor dan semua admin (notifikasi + email), sekali.
// Laporan tetap bisa dikirim setelah batas; saat dikirim, inspeksi ditandai terlambat.
const INTERVAL_MS = 5 * 60 * 1000; // cek tiap 5 menit

// Waktu batas dalam WIB, dihitung dari sisa detik agar tidak bergantung zona waktu server.
const teksBatas = (sisaDetik) => formatTanggalJam(new Date(Date.now() + Number(sisaDetik) * 1000));

// "2 jam 15 menit"
function lamaWaktu(detik) {
  const menit = Math.max(1, Math.round(Math.abs(Number(detik)) / 60));
  const jam = Math.floor(menit / 60);
  const sisa = menit % 60;
  return [jam && `${jam} jam`, sisa && `${sisa} menit`].filter(Boolean).join(' ');
}

async function kirimNotifikasi(userId, judul, pesan, tipe, bookingId) {
  await db.execute(
    'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
    [userId, judul, pesan, tipe, bookingId]
  );
}

async function kirimEmail(to, subject, isi) {
  if (!to) return;
  try {
    await sendEmail({ to, subject, html: emailTemplate(isi) });
  } catch (e) {
    console.error('[batas inspeksi] email:', e.message);
  }
}

async function ingatkanInspektor(r) {
  // Bersyarat agar pengingat hanya terkirim sekali walau pemeriksaan berjalan bersamaan.
  const [upd] = await db.execute(
    'UPDATE inspections SET deadline_reminded = 1 WHERE id = ? AND deadline_reminded = 0', [r.id]
  );
  if (upd.affectedRows === 0) return;

  const batas = teksBatas(r.sisa_detik);
  await kirimNotifikasi(r.inspector_id, 'Segera Kirim Laporan Inspeksi',
    `Laporan inspeksi ${r.booking_number} harus dikirim ke admin paling lambat ${batas} (sisa ${lamaWaktu(r.sisa_detik)}).`,
    'warning', r.booking_id);
  await kirimEmail(r.inspector_email, `Sisa ${lamaWaktu(r.sisa_detik)} untuk Laporan ${r.booking_number} — AutoVision`, {
    title: 'Batas Waktu Laporan Inspeksi',
    name: r.inspector_name,
    lines: [
      `Laporan inspeksi untuk booking ${r.booking_number} belum dikirim ke admin. Laporan wajib dikirim dalam ${BATAS_INSPEKSI_JAM} jam sejak inspeksi dimulai.`,
    ],
    info: [
      ['Nomor booking', r.booking_number],
      ['Kendaraan', r.kendaraan || '-'],
      ['Batas pengiriman', batas],
      ['Sisa waktu', lamaWaktu(r.sisa_detik)],
    ],
    button: { label: 'Lanjutkan Inspeksi', url: linkWeb(`/inspector/inspection/${r.booking_id}`) },
    afterLines: ['Laporan yang dikirim setelah batas waktu tetap diterima, tetapi ditandai terlambat.'],
  });
  console.log(`[batas inspeksi] pengingat ${r.booking_number} terkirim.`);
}

async function laporkanTerlambat(r) {
  const [upd] = await db.execute(
    'UPDATE inspections SET late_notified = 1, deadline_reminded = 1 WHERE id = ? AND late_notified = 0', [r.id]
  );
  if (upd.affectedRows === 0) return;

  const batas = teksBatas(r.sisa_detik);
  const info = [
    ['Nomor booking', r.booking_number],
    ['Kendaraan', r.kendaraan || '-'],
    ['Inspektor', r.inspector_name || '-'],
    ['Batas pengiriman', batas],
  ];

  // Inspektor
  await kirimNotifikasi(r.inspector_id, 'Batas Waktu Laporan Terlewati',
    `Batas ${BATAS_INSPEKSI_JAM} jam untuk laporan ${r.booking_number} sudah terlewati (${batas}). Segera kirim laporan; laporan ini akan ditandai terlambat dan admin sudah diberi tahu.`,
    'warning', r.booking_id);
  await kirimEmail(r.inspector_email, `Laporan ${r.booking_number} Melewati Batas Waktu — AutoVision`, {
    title: 'Batas Waktu Laporan Terlewati',
    name: r.inspector_name,
    lines: [
      `Laporan inspeksi untuk booking ${r.booking_number} belum dikirim, padahal batas ${BATAS_INSPEKSI_JAM} jam sejak inspeksi dimulai sudah terlewati.`,
      'Segera lengkapi dan kirim laporan. Laporan tetap bisa dikirim, tetapi akan ditandai terlambat, dan admin sudah diberi tahu.',
    ],
    info,
    button: { label: 'Lanjutkan Inspeksi', url: linkWeb(`/inspector/inspection/${r.booking_id}`) },
  });

  // Semua admin
  const [admins] = await db.execute("SELECT id, name, email FROM users WHERE role = 'admin'");
  for (const a of admins) {
    await kirimNotifikasi(a.id, 'Laporan Inspeksi Terlambat',
      `Inspektor ${r.inspector_name || '-'} belum mengirim laporan ${r.booking_number} melewati batas ${BATAS_INSPEKSI_JAM} jam (${batas}).`,
      'warning', r.booking_id);
    await kirimEmail(a.email, `Laporan ${r.booking_number} Terlambat — AutoVision`, {
      title: 'Laporan Inspeksi Terlambat',
      name: a.name,
      lines: [
        `Inspektor belum mengirim laporan inspeksi melewati batas ${BATAS_INSPEKSI_JAM} jam sejak inspeksi dimulai. Silakan hubungi inspektor atau tindak lanjuti booking ini.`,
      ],
      info,
      button: { label: 'Buka Detail Booking', url: linkWeb(`/admin/bookings/${r.booking_id}`) },
    });
  }
  console.log(`[batas inspeksi] ${r.booking_number} terlambat, inspektor & admin diberi tahu.`);
}

async function runInspectionDeadlineCheck() {
  try {
    const [rows] = await db.execute(
      `SELECT i.id, i.booking_id, i.inspector_id, i.deadline_reminded, i.late_notified,
              ${sqlSisaDetik('i')} AS sisa_detik,
              b.booking_number, u.name AS inspector_name, u.email AS inspector_email,
              COALESCE(NULLIF(TRIM(CONCAT_WS(' ', i.brand, i.model)), ''), vcat.name) AS kendaraan
         FROM inspections i
         JOIN bookings b ON b.id = i.booking_id
         LEFT JOIN users u ON u.id = i.inspector_id
         LEFT JOIN vehicle_categories vcat ON vcat.id = b.category_id
        WHERE i.status = 'in_progress' AND i.deadline_at IS NOT NULL
          AND b.status NOT IN ('cancelled', 'completed')
          AND ((i.late_notified = 0 AND NOW() >= i.deadline_at)
            OR (i.deadline_reminded = 0 AND NOW() >= DATE_SUB(i.deadline_at, INTERVAL ${PENGINGAT_SEBELUM_JAM} HOUR)))`
    );
    for (const r of rows) {
      try {
        if (Number(r.sisa_detik) <= 0) await laporkanTerlambat(r);
        else await ingatkanInspektor(r);
      } catch (e) {
        console.error('[batas inspeksi]', r.booking_number, e.message);
      }
    }
  } catch (e) {
    console.error('[batas inspeksi]', e.message);
  }
}

function startInspectionDeadlineScheduler() {
  setTimeout(runInspectionDeadlineCheck, 45 * 1000);
  setInterval(runInspectionDeadlineCheck, INTERVAL_MS);
  console.log(`Inspection deadline scheduler aktif (batas ${BATAS_INSPEKSI_JAM} jam, pengingat ${PENGINGAT_SEBELUM_JAM} jam sebelumnya, cek tiap 5 menit).`);
}

module.exports = { startInspectionDeadlineScheduler, runInspectionDeadlineCheck };
