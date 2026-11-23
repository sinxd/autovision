const db = require('../config/db');
const { sendEmail, emailTemplate, jadwalEmail, linkWeb } = require('./sendEmail');

// (#17) Pengingat jadwal inspeksi otomatis:
//  - H-1  : ~24 jam sebelum jadwal
//  - "beberapa jam" : <= SOON_HOURS jam sebelum jadwal
// Berjalan berkala (tanpa dependency tambahan, memakai setInterval).

const SOON_HOURS = 3;          // "beberapa jam sebelum"
const INTERVAL_MS = 15 * 60 * 1000; // cek tiap 15 menit

function buildScheduledDate(dateStr, timeStr) {
  const d = String(dateStr || '').slice(0, 10);          // YYYY-MM-DD
  const t = String(timeStr || '00:00:00').slice(0, 8);    // HH:MM:SS
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const dt = new Date(`${d}T${t}`);
  return isNaN(dt.getTime()) ? null : dt;
}

async function notify(userId, title, message, bookingId) {
  if (!userId) return;
  await db.execute(
    `INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)`,
    [userId, title, message, 'info', bookingId]
  );
}

async function sendReminder(b, kind) {
  const when = kind === 'H-1' ? 'besok' : `dalam beberapa jam (sekitar pukul ${String(b.scheduled_time).slice(0, 5)})`;
  const kendaraan = b.brand_name ? `${b.brand_name} ${b.model_name || ''}`.trim() : (b.category_name || 'kendaraan Anda');
  const title = kind === 'H-1' ? 'Pengingat: Inspeksi Besok' : 'Pengingat: Inspeksi Sebentar Lagi';
  const msg = `Inspeksi ${kendaraan} (${b.booking_number}) dijadwalkan ${when}.`;

  // Notifikasi in-app untuk customer & inspektor
  await notify(b.customer_id, title, msg, b.id);
  if (b.inspector_id) await notify(b.inspector_id, title, msg, b.id);

  // Email ke customer (fail-safe)
  if (b.customer_email) {
    try {
      await sendEmail({
        to: b.customer_email,
        subject: `${title} — AutoVision (${b.booking_number})`,
        html: emailTemplate({
          title,
          name: b.customer_name,
          lines: [`Ini pengingat bahwa inspeksi untuk <b>${kendaraan}</b> dijadwalkan ${when}.`],
          info: [
            ['Nomor booking', b.booking_number],
            ['Jadwal inspeksi', jadwalEmail(b.scheduled_date, b.scheduled_time)],
            ['Lokasi', [b.city_name, b.address].filter(Boolean).join(' — ') || '-'],
            ['Inspektor', b.inspector_name || '-'],
          ],
          button: { label: 'Lihat Detail Booking', url: linkWeb(`/customer/booking/${b.id}`) },
          afterLines: ['Mohon pastikan kendaraan dan dokumennya (STNK/BPKB) siap di lokasi sesuai jadwal.'],
        }),
      });
    } catch (e) {
      console.error('[reminder email]', e.message);
    }
  }
}

async function runReminderCheck() {
  try {
    const [rows] = await db.execute(
      `SELECT b.id, b.booking_number, b.scheduled_date, b.scheduled_time,
              b.customer_id, b.inspector_id, b.reminder_h1_sent, b.reminder_soon_sent,
              cb.name AS brand_name, cm.name AS model_name, vcat.name AS category_name,
              u.name AS customer_name, u.email AS customer_email,
              b.address, c.name AS city_name, ins.name AS inspector_name
       FROM bookings b
       LEFT JOIN cities c ON b.city_id = c.id
       LEFT JOIN users ins ON b.inspector_id = ins.id
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
       JOIN users u ON b.customer_id = u.id
       WHERE b.status IN ('confirmed', 'pending')
         AND b.payment_status = 'paid'`
    );

    const now = Date.now();
    for (const b of rows) {
      try {
        const sched = buildScheduledDate(b.scheduled_date, b.scheduled_time);
        if (!sched) continue;
        const diffH = (sched.getTime() - now) / 3600000;
        if (diffH <= 0) continue; // jadwal sudah lewat

        if (diffH <= 24 && !b.reminder_h1_sent) {
          await sendReminder(b, 'H-1');
          await db.execute('UPDATE bookings SET reminder_h1_sent = 1 WHERE id = ?', [b.id]);
        }
        if (diffH <= SOON_HOURS && !b.reminder_soon_sent) {
          await sendReminder(b, 'soon');
          await db.execute('UPDATE bookings SET reminder_soon_sent = 1 WHERE id = ?', [b.id]);
        }
      } catch (e) {
        console.error('[reminder booking]', b.id, e.message);
      }
    }
  } catch (e) {
    // Bila kolom reminder belum ada (SQL 09 belum dijalankan), jangan crash.
    console.error('[reminder check]', e.message);
  }
}

function startReminderScheduler() {
  // jalankan sekali saat start (beri jeda agar koneksi DB siap), lalu berkala
  setTimeout(runReminderCheck, 20 * 1000);
  setInterval(runReminderCheck, INTERVAL_MS);
  console.log('Reminder scheduler aktif (cek tiap 15 menit).');
}

module.exports = { startReminderScheduler };
