const db = require('../config/db');
const { sendEmail, emailTemplate, jadwalEmail, linkWeb } = require('./sendEmail');
const { formatTanggalJam } = require('./tanggal');
const { logActivity } = require('./activityLog');
const { sqlSandboxBooking } = require('./sandbox');
const emailAdmin = require('./emailAdmin');

let sapaanInspektor = async () => {};
try { ({ sapaanInspektor } = require('./autoChat')); } catch (e) { /* chat otomatis opsional */ }

// ─────────────────────────────────────────────────────────────────────────────
// Batas waktu penugasan inspektor (permintaan 24 Nov 2026).
//  1. Admin belum menugaskan inspektor 24 jam setelah pembayaran lunas
//     -> sistem menugaskan otomatis inspektor yang tersedia di kota tersebut.
//  2. Inspektor tidak menerima/menolak dalam 24 jam setelah ditugaskan
//     -> tugas dilepas dan dicarikan inspektor pengganti secara otomatis.
//  3. Bila jadwal sudah dekat, berlaku batas yang lebih dulu tercapai:
//     admin paling lambat 6 jam sebelum jadwal (agar inspektor pengganti masih
//     punya waktu merespons), inspektor paling lambat 3 jam sebelum jadwal.
//     Inspektor selalu diberi minimal 1 jam sejak ditugaskan.
//  4. Sampai 3 jam sebelum jadwal belum ada inspektor yang menerima
//     -> booking ditandai "Perlu jadwal ulang"; admin mengusulkan jadwal baru
//        dan customer boleh membatalkan dengan pengembalian dana penuh.
// Dalam mode sandbox (booking boleh untuk hari yang sama) aturan 3 dan 4
// tidak dipakai untuk BOOKING UJI (milik akun penguji); yang berlaku hanya
// batas 24 jam. Booking uji juga hanya ditugaskan ke inspektor penguji.
// Parameter `sandbox` pada fungsi di bawah: false (aturan normal), true
// (aturan sandbox), atau kondisi SQL per booking (lihat sqlSandboxBooking).
// Semua waktu dihitung database (NOW()) sehingga tidak bergantung zona waktu server.
// ─────────────────────────────────────────────────────────────────────────────
const BATAS_JAM = 24;
const ADMIN_SEBELUM_JADWAL_JAM = 6;
const INSPEKTOR_SEBELUM_JADWAL_JAM = 3;
const PENGINGAT_RESPONS_JAM = 3;   // pengingat ke inspektor saat sisa waktu merespons tinggal 3 jam
const MINIMAL_RESPONS_JAM = 1;
const ALASAN_TANPA_INSPEKTOR = 'Belum ada inspektor yang menerima tugas hingga 3 jam sebelum jadwal.';
const CATATAN_REFUND_PENUH = 'Belum ada inspektor yang dapat menerima tugas sebelum jadwal — dana dikembalikan penuh.';

const JADWAL = (a) => `TIMESTAMP(${a}.scheduled_date, ${a}.scheduled_time)`;
const BATAS_AKHIR = (a) => `(${JADWAL(a)} - INTERVAL ${INSPEKTOR_SEBELUM_JADWAL_JAM} HOUR)`;
// Booking lunas yang belum punya inspektor / inspektornya belum menerima tugas
const MENUNGGU_TUGAS = (a) =>
  `${a}.status = 'pending' AND ${a}.payment_status = 'paid' AND ${a}.inspector_id IS NULL`;
const MENUNGGU_RESPONS = (a) =>
  `${a}.status IN ('pending', 'confirmed') AND ${a}.payment_status = 'paid'
   AND ${a}.inspector_id IS NOT NULL AND ${a}.inspector_accepted = 0`;
// Tenggat admin menugaskan & tenggat inspektor merespons
const pilihSandbox = (sandbox, versiSandbox, versiNormal) => {
  if (sandbox === true) return versiSandbox;
  if (!sandbox) return versiNormal;
  return `IF(${sandbox}, ${versiSandbox}, ${versiNormal})`;
};
const tenggatTugas = (a, sandbox) => pilihSandbox(sandbox,
  `(${a}.assign_wait_since + INTERVAL ${BATAS_JAM} HOUR)`,
  `LEAST(${a}.assign_wait_since + INTERVAL ${BATAS_JAM} HOUR, ${JADWAL(a)} - INTERVAL ${ADMIN_SEBELUM_JADWAL_JAM} HOUR)`);
const tenggatRespons = (a, sandbox) => pilihSandbox(sandbox,
  `(${a}.assigned_at + INTERVAL ${BATAS_JAM} HOUR)`,
  `GREATEST(LEAST(${a}.assigned_at + INTERVAL ${BATAS_JAM} HOUR, ${BATAS_AKHIR(a)}),
              ${a}.assigned_at + INTERVAL ${MINIMAL_RESPONS_JAM} HOUR)`);
// Syarat "sebelum batas akhir" yang tidak berlaku bagi booking sandbox
const sebelumBatasAkhir = (a, sandbox) => {
  if (sandbox === true) return '';
  if (!sandbox) return `AND NOW() < ${BATAS_AKHIR(a)}`;
  return `AND ((${sandbox}) OR NOW() < ${BATAS_AKHIR(a)})`;
};

// Kolom tambahan untuk daftar/detail booking: sisa detik sampai tenggat (negatif = lewat).
const sqlSisaPenugasan = (a, sandbox) => `
  IF(${MENUNGGU_TUGAS(a)}, TIMESTAMPDIFF(SECOND, NOW(), ${tenggatTugas(a, sandbox)}), NULL) AS sisa_detik_tugas,
  IF(${MENUNGGU_RESPONS(a)}, TIMESTAMPDIFF(SECOND, NOW(), ${tenggatRespons(a, sandbox)}), NULL) AS sisa_detik_respons`;

// Booking yang perlu dijadwalkan ulang karena tidak ada inspektor: customer berhak refund 100%.
const refundPenuh = (b) =>
  ['needs_reschedule', 'reschedule_pending'].includes(b.status) && b.issue_reason === ALASAN_TANPA_INSPEKTOR;

const waktuDariSisa = (detik) => formatTanggalJam(new Date(Date.now() + Number(detik) * 1000));
const penolakDari = (teks) => String(teks || '').split(',').map((s) => s.trim()).filter(Boolean);

async function beriTahu(userId, judul, pesan, tipe, bookingId) {
  await db.execute(
    'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
    [userId, judul, pesan, tipe, bookingId]
  );
}
async function beriTahuAdmin(judul, pesan, tipe, bookingId) {
  const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
  for (const a of admins) await beriTahu(a.id, judul, pesan, tipe, bookingId);
}
async function kirimEmailAman(to, subject, isi) {
  if (!to) return;
  try { await sendEmail({ to, subject, html: emailTemplate(isi) }); } catch (e) { console.error('[penugasan] email:', e.message); }
}

const keMenit = (t) => {
  const [h, m] = String(t || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/**
 * Inspektor yang paling cocok untuk booking: aktif, bertugas di kota yang sama,
 * belum pernah menolak/melewatkan booking ini, tidak bentrok jadwal (jeda 2 jam),
 * dan kuota hariannya (4 tugas) belum penuh — aturan yang sama dengan penugasan
 * oleh admin. Dipilih yang tugasnya paling sedikit pada hari itu, lalu secara keseluruhan.
 */
async function cariInspektor(bk) {
  const [kandidat] = await db.execute(
    `SELECT u.id, u.name,
            (SELECT COUNT(*) FROM bookings x WHERE x.inspector_id = u.id AND x.scheduled_date >= CURDATE()
               AND x.status NOT IN ('cancelled', 'completed')) AS tugas_aktif
       FROM users u
      WHERE u.role = 'inspector' AND u.is_active = 1 AND u.city_id = ?
        -- booking uji (milik akun penguji) hanya untuk inspektor penguji
        AND (u.is_tester = 1 OR NOT EXISTS (
              SELECT 1 FROM bookings bb JOIN users pc ON pc.id = bb.customer_id
               WHERE bb.id = ? AND pc.is_tester = 1))`,
    [bk.city_id, bk.id]
  );
  const ditolak = new Set(penolakDari(bk.rejected_by));
  const menit = keMenit(bk.scheduled_time);
  const cocok = [];
  for (const k of kandidat) {
    if (ditolak.has(String(k.id))) continue;
    const [hariItu] = await db.execute(
      `SELECT scheduled_time FROM bookings
        WHERE inspector_id = ? AND scheduled_date = ? AND id != ? AND status NOT IN ('cancelled', 'completed')`,
      [k.id, bk.scheduled_date, bk.id]
    );
    if (hariItu.length >= 4) continue;
    if (hariItu.some((t) => Math.abs(keMenit(t.scheduled_time) - menit) < 120)) continue;
    cocok.push({ ...k, tugas_hari: hariItu.length, acak: Math.random() });
  }
  cocok.sort((a, b) => a.tugas_hari - b.tugas_hari || a.tugas_aktif - b.tugas_aktif || a.acak - b.acak);
  return cocok[0] || null;
}

/**
 * Pemberitahuan (notifikasi + email) kepada inspektor yang baru ditugaskan,
 * lengkap dengan batas waktu menerima/menolak. Dipakai penugasan oleh admin
 * maupun penugasan otomatis.
 */
async function beriTahuTugasBaru(bookingId, inspectorId, { otomatis = false } = {}) {
  const sandbox = await sqlSandboxBooking('b');
  const [[bk]] = await db.execute(
    `SELECT b.booking_number, b.scheduled_date, b.scheduled_time, b.address, c.name AS city_name,
            ins.name, ins.email,
            IF(${MENUNGGU_RESPONS('b')}, TIMESTAMPDIFF(SECOND, NOW(), ${tenggatRespons('b', sandbox)}), NULL) AS sisa
       FROM bookings b
       LEFT JOIN cities c ON c.id = b.city_id
       JOIN users ins ON ins.id = ?
      WHERE b.id = ?`,
    [inspectorId, bookingId]
  );
  if (!bk) return;
  // Batas hanya berlaku untuk booking yang menunggu respons (bukan saat jadwal ulang / inspeksi berjalan)
  const batas = bk.sisa === null ? null : waktuDariSisa(bk.sisa);
  await beriTahu(inspectorId, 'Tugas Inspeksi Baru',
    `Anda mendapat tugas inspeksi ${bk.booking_number}. Silakan Terima atau Tolak` +
    (batas ? ` sebelum ${batas}; bila tidak direspons, tugas dialihkan ke inspektor lain.` : ' tugas ini.'),
    'new_assignment', bookingId);
  await kirimEmailAman(bk.email, `Tugas Inspeksi Baru — ${bk.booking_number}`, {
    title: 'Tugas Inspeksi Baru',
    name: bk.name,
    lines: [`Anda ${otomatis ? 'ditugaskan otomatis oleh sistem' : 'ditugaskan oleh admin'} untuk inspeksi berikut.`],
    info: [
      ['Nomor booking', bk.booking_number],
      ['Jadwal inspeksi', jadwalEmail(bk.scheduled_date, bk.scheduled_time)],
      ['Lokasi', [bk.city_name, bk.address].filter(Boolean).join(' — ') || '-'],
      ...(batas ? [['Batas menerima tugas', batas]] : []),
    ],
    button: { label: 'Terima atau Tolak Tugas', url: linkWeb('/inspector/bookings') },
    afterLines: ['Bila tugas tidak diterima atau ditolak sampai batas waktu, tugas dialihkan ke inspektor lain.'],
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

/**
 * Menugaskan inspektor ke booking beserta seluruh pemberitahuannya:
 * notifikasi customer & inspektor, sapaan chat, dan email.
 */
async function tugaskanInspektor(bookingId, inspectorId, { otomatis = false } = {}) {
  await db.execute(
    `UPDATE bookings SET inspector_id = ?, inspector_accepted = 0,
       assigned_at = NOW(), assign_wait_since = NULL
     WHERE id = ?`,
    [inspectorId, bookingId]
  );
  await beriTahuTugasBaru(bookingId, inspectorId, { otomatis });
  await sapaanInspektor(bookingId, inspectorId);
  await kabarCustomerInspektor(bookingId);
}

/**
 * Penugasan manual oleh admin dari halaman Manajemen Booking (updateBookingAdmin):
 * penyimpanan & sapaan chat sudah dilakukan di sana; di sini hanya pemberitahuan.
 */
async function kabarPenugasanManual(bookingId, inspectorId) {
  await beriTahuTugasBaru(bookingId, inspectorId);
  await kabarCustomerInspektor(bookingId);
}

// Cari & tugaskan inspektor otomatis. Mengembalikan nama inspektor, atau null bila tidak ada.
async function tugaskanOtomatis(bk, alasan) {
  const pilihan = await cariInspektor(bk);
  if (!pilihan) {
    // Beri tahu admin sekali untuk setiap masa tunggu
    const [sudah] = await db.execute(
      `SELECT 1 FROM notifications n JOIN bookings b ON b.id = n.booking_id
        WHERE n.booking_id = ? AND n.title = 'Belum Ada Inspektor Tersedia'
          AND n.created_at >= COALESCE(b.assign_wait_since, NOW() - INTERVAL 1 DAY) LIMIT 1`,
      [bk.id]
    );
    if (sudah.length === 0) {
      const pesan = `${alasan} Sistem tidak menemukan inspektor yang tersedia untuk booking ${bk.booking_number}. Mohon tugaskan secara manual.`;
      await beriTahuAdmin('Belum Ada Inspektor Tersedia', pesan, 'warning', bk.id);
      emailAdmin.tanpaInspektor(bk.id, 'Belum Ada Inspektor Tersedia', pesan).catch(() => {});
    }
    return null;
  }
  await tugaskanInspektor(bk.id, pilihan.id, { otomatis: true });
  await beriTahuAdmin('Inspektor Ditugaskan Otomatis',
    `${alasan} Sistem menugaskan ${pilihan.name} untuk booking ${bk.booking_number}.`, 'info', bk.id);
  await logActivity(null, 'Penugasan Otomatis', `${bk.booking_number}: ${pilihan.name}. ${alasan}`);
  return pilihan.name;
}

/**
 * Melepas inspektor yang belum merespons (bila ada) dan mencatatnya di rejected_by
 * agar tidak ditugaskan ulang otomatis. Mengembalikan daftar penolak terbaru,
 * atau null bila booking sudah berubah (mis. baru saja diterima).
 */
async function lepasInspektor(bk, setLain, paramsLain = []) {
  const penolak = penolakDari(bk.rejected_by);
  if (bk.inspector_id && !penolak.includes(String(bk.inspector_id))) penolak.push(String(bk.inspector_id));
  const [upd] = await db.execute(
    `UPDATE bookings SET inspector_id = NULL, inspector_accepted = 0, assigned_at = NULL, rejected_by = ?, ${setLain}
      WHERE id = ? AND inspector_id <=> ? AND inspector_accepted = 0 AND status IN ('pending', 'confirmed')`,
    [penolak.join(',') || null, ...paramsLain, bk.id, bk.inspector_id ?? null]
  );
  return upd.affectedRows > 0 ? penolak.join(',') : null;
}

async function runPenugasanCheck() {
  try {
    const sandbox = await sqlSandboxBooking('b');

    // 0. Catat sejak kapan booking menunggu (mis. pembayaran baru lunas / data lama)
    await db.execute(`UPDATE bookings b SET b.assign_wait_since = NOW() WHERE ${MENUNGGU_TUGAS('b')} AND b.assign_wait_since IS NULL`);
    await db.execute(`UPDATE bookings b SET b.assigned_at = NOW() WHERE ${MENUNGGU_RESPONS('b')} AND b.assigned_at IS NULL`);

    // 1. Jadwal tinggal 3 jam dan belum ada inspektor yang menerima -> perlu jadwal ulang
    {
      const [dekat] = await db.execute(
        `SELECT b.id, b.booking_number, b.customer_id, b.inspector_id, b.rejected_by, b.scheduled_date, b.scheduled_time,
                cu.name AS customer_name, cu.email AS customer_email
           FROM bookings b JOIN users cu ON cu.id = b.customer_id
          WHERE NOW() >= ${BATAS_AKHIR('b')}
            AND ((${MENUNGGU_TUGAS('b')}) OR ((${MENUNGGU_RESPONS('b')}) AND NOW() >= ${tenggatRespons('b', false)}))
            ${sandbox ? `AND NOT (${sandbox})` : ''}`
      );
      for (const bk of dekat) {
        const lepas = await lepasInspektor(bk,
          "status = 'needs_reschedule', issue_reason = ?, assign_wait_since = NULL", [ALASAN_TANPA_INSPEKTOR]);
        if (lepas === null) continue;
        if (bk.inspector_id) {
          await beriTahu(bk.inspector_id, 'Tugas Dilepas',
            `Tugas booking ${bk.booking_number} dilepas karena tidak diterima sebelum batas waktu.`, 'warning', bk.id);
        }
        const pesanAdmin = `Booking ${bk.booking_number} belum mendapat inspektor sampai 3 jam sebelum jadwal. Usulkan jadwal baru kepada customer.`;
        await beriTahuAdmin('Perlu Jadwal Ulang', pesanAdmin, 'warning', bk.id);
        emailAdmin.tanpaInspektor(bk.id, 'Perlu Jadwal Ulang', pesanAdmin).catch(() => {});
        await beriTahu(bk.customer_id, 'Inspeksi Perlu Dijadwalkan Ulang',
          `Belum ada inspektor yang dapat menerima tugas untuk booking ${bk.booking_number}. Admin akan mengusulkan jadwal baru; ` +
          'bila tidak berkenan, Anda dapat membatalkan booking dengan pengembalian dana penuh.', 'warning', bk.id);
        await kirimEmailAman(bk.customer_email, `Inspeksi Perlu Dijadwalkan Ulang — ${bk.booking_number}`, {
          title: 'Inspeksi Perlu Dijadwalkan Ulang',
          name: bk.customer_name,
          lines: ['Mohon maaf, sampai saat ini belum ada inspektor yang dapat menerima tugas untuk booking Anda.'],
          info: [['Nomor booking', bk.booking_number], ['Jadwal semula', jadwalEmail(bk.scheduled_date, bk.scheduled_time)]],
          button: { label: 'Lihat Detail Booking', url: linkWeb(`/customer/booking/${bk.id}`) },
          afterLines: ['Admin akan mengusulkan jadwal baru melalui website. Bila jadwal baru tidak sesuai, Anda dapat membatalkan booking dan dana dikembalikan penuh.'],
        });
        await logActivity(null, 'Perlu Jadwal Ulang (Otomatis)', `${bk.booking_number}: ${ALASAN_TANPA_INSPEKTOR}`);
      }
    }

    // 1b. Pengingat ke inspektor: sisa waktu merespons tinggal <= 3 jam (sekali per penugasan,
    //     dan baru setelah 1 jam sejak ditugaskan agar tidak bertumpuk dengan email tugas baru)
    const [perluIngat] = await db.execute(
      `SELECT b.id, b.booking_number, b.inspector_id, b.scheduled_date, b.scheduled_time,
              u.name AS inspector_name, u.email AS inspector_email,
              TIMESTAMPDIFF(SECOND, NOW(), ${tenggatRespons('b', sandbox)}) AS sisa
         FROM bookings b JOIN users u ON u.id = b.inspector_id
        WHERE ${MENUNGGU_RESPONS('b')}
          AND NOW() >= b.assigned_at + INTERVAL 1 HOUR
          AND NOW() < ${tenggatRespons('b', sandbox)}
          AND NOW() >= ${tenggatRespons('b', sandbox)} - INTERVAL ${PENGINGAT_RESPONS_JAM} HOUR
          AND (b.assign_reminded_at IS NULL OR b.assign_reminded_at < b.assigned_at)`
    );
    for (const bk of perluIngat) {
      const [upd] = await db.execute(
        'UPDATE bookings SET assign_reminded_at = NOW() WHERE id = ? AND (assign_reminded_at IS NULL OR assign_reminded_at < assigned_at)',
        [bk.id]
      );
      if (upd.affectedRows === 0) continue;
      const batas = waktuDariSisa(bk.sisa);
      await beriTahu(bk.inspector_id, 'Segera Terima atau Tolak Tugas',
        `Tugas ${bk.booking_number} belum Anda respons. Terima atau tolak sebelum ${batas}; bila tidak, tugas dialihkan ke inspektor lain.`,
        'warning', bk.id);
      await kirimEmailAman(bk.inspector_email, `Segera Respons Tugas ${bk.booking_number} — AutoVision`, {
        title: 'Tugas Menunggu Respons Anda',
        name: bk.inspector_name,
        lines: ['Tugas inspeksi berikut belum Anda terima atau tolak.'],
        info: [
          ['Nomor booking', bk.booking_number],
          ['Jadwal inspeksi', jadwalEmail(bk.scheduled_date, bk.scheduled_time)],
          ['Batas merespons', batas],
        ],
        button: { label: 'Terima atau Tolak Tugas', url: linkWeb('/inspector/bookings') },
        afterLines: ['Bila tidak direspons sampai batas waktu, tugas dialihkan otomatis ke inspektor lain.'],
      });
    }

    // 2. Inspektor tidak merespons dalam batas waktu -> lepas tugas & cari pengganti
    const [diam] = await db.execute(
      `SELECT b.id, b.booking_number, b.city_id, b.scheduled_date, b.scheduled_time, b.rejected_by,
              b.inspector_id, u.name AS inspector_name
         FROM bookings b LEFT JOIN users u ON u.id = b.inspector_id
        WHERE ${MENUNGGU_RESPONS('b')} AND NOW() >= ${tenggatRespons('b', sandbox)}
          ${sebelumBatasAkhir('b', sandbox)}`
    );
    for (const bk of diam) {
      const penolak = await lepasInspektor(bk, "status = 'pending', assign_wait_since = NOW()");
      if (penolak === null) continue;
      await beriTahu(bk.inspector_id, 'Tugas Dialihkan',
        `Tugas booking ${bk.booking_number} dialihkan ke inspektor lain karena tidak diterima atau ditolak dalam batas waktu.`,
        'warning', bk.id);
      await logActivity(null, 'Tugas Dilepas Otomatis', `${bk.booking_number}: ${bk.inspector_name || '-'} tidak merespons.`);
      await tugaskanOtomatis({ ...bk, rejected_by: penolak },
        `${bk.inspector_name || 'Inspektor'} tidak merespons tugas dalam batas waktu.`);
    }

    // 3. Admin belum menugaskan dalam batas waktu -> tugaskan otomatis
    const [belum] = await db.execute(
      `SELECT b.id, b.booking_number, b.city_id, b.scheduled_date, b.scheduled_time, b.rejected_by
         FROM bookings b
        WHERE ${MENUNGGU_TUGAS('b')} AND NOW() >= ${tenggatTugas('b', sandbox)}
          ${sebelumBatasAkhir('b', sandbox)}`
    );
    for (const bk of belum) {
      await tugaskanOtomatis(bk, 'Admin belum menugaskan inspektor dalam batas waktu.');
    }
  } catch (e) {
    console.error('[penugasan]', e.message);
  }
}

function startPenugasanScheduler() {
  setTimeout(runPenugasanCheck, 60 * 1000);
  setInterval(runPenugasanCheck, 5 * 60 * 1000);
  console.log('Penugasan scheduler aktif (batas 24 jam admin & inspektor, cek tiap 5 menit).');
}

module.exports = {
  BATAS_JAM, ALASAN_TANPA_INSPEKTOR, CATATAN_REFUND_PENUH, sqlSisaPenugasan, refundPenuh,
  tugaskanInspektor, beriTahuTugasBaru, kabarPenugasanManual, cariInspektor, runPenugasanCheck, startPenugasanScheduler,
};
