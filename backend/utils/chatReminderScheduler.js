const db = require('../config/db');
const { sendEmail, emailTemplate, linkWeb, esc } = require('./sendEmail');

// Mengirim SATU email reminder per percakapan bila ada pesan yang belum dibaca
// lebih dari UNREAD_HOURS jam. Tidak mengirim email tiap pesan (agar tidak berat
// & spam). Tanpa preview isi pesan — hanya pemberitahuan ada pesan masuk.

const UNREAD_HOURS = 1;              // ambang "belum dibaca" (jam)
const INTERVAL_MS = 10 * 60 * 1000;  // cek tiap 10 menit

async function runChatReminderCheck() {
  try {
    // Cari pasangan (pengirim -> penerima) yang punya pesan belum dibaca,
    // belum pernah diingatkan, dan sudah lewat UNREAD_HOURS jam.
    const [pairs] = await db.execute(
      `SELECT c.sender_id, c.receiver_id, COUNT(*) AS jml
         FROM chats c
        WHERE c.is_read = 0
          AND c.reminder_sent = 0
          AND c.created_at <= (NOW() - INTERVAL ${UNREAD_HOURS} HOUR)
        GROUP BY c.sender_id, c.receiver_id`
    );

    for (const p of pairs) {
      try {
        const [rcv] = await db.execute('SELECT name, email, role FROM users WHERE id = ?', [p.receiver_id]);
        const [snd] = await db.execute('SELECT name, role FROM users WHERE id = ?', [p.sender_id]);
        const receiver = rcv[0];
        const senderName = snd[0]?.name || 'Pengguna';
        const senderRole = snd[0]?.role === 'inspector' ? 'inspektor'
                         : snd[0]?.role === 'customer' ? 'customer'
                         : (snd[0]?.role || 'pengguna');

        if (receiver && receiver.email) {
          await sendEmail({
            to: receiver.email,
            subject: 'Ada pesan yang belum dibaca — AutoVision',
            html: emailTemplate({
              title: 'Pesan Belum Dibaca',
              name: receiver.name,
              lines: [
                `Anda memiliki ${p.jml > 1 ? `${p.jml} pesan` : 'pesan'} dari <b>${esc(senderName)}</b> (${senderRole}) yang belum dibaca di AutoVision.`,
              ],
              button: {
                label: 'Buka Chat',
                url: linkWeb(`/${['admin', 'inspector'].includes(receiver.role) ? receiver.role : 'customer'}/chat`),
              },
              afterLines: ['Isi pesan tidak ditampilkan di email demi privasi. Silakan login untuk membaca dan membalasnya.'],
            }),
          });
        }

        // Notifikasi in-app sekali (sebagai pengingat)
        if (receiver) {
          await db.execute(
            'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)',
            [p.receiver_id, 'Pesan Belum Dibaca 💬', `Ada pesan dari ${senderName} yang belum Anda baca.`, 'info']
          );
        }

        // Tandai pesan-pesan unread ini agar tidak diingatkan lagi.
        await db.execute(
          `UPDATE chats SET reminder_sent = 1
            WHERE sender_id = ? AND receiver_id = ? AND is_read = 0`,
          [p.sender_id, p.receiver_id]
        );
      } catch (e) {
        console.error('[chat reminder pair]', p.sender_id, '->', p.receiver_id, e.message);
      }
    }
  } catch (e) {
    // Bila kolom reminder_sent belum ada (SQL 11 belum dijalankan), jangan crash.
    console.error('[chat reminder check]', e.message);
  }
}

function startChatReminderScheduler() {
  setTimeout(runChatReminderCheck, 30 * 1000);
  setInterval(runChatReminderCheck, INTERVAL_MS);
  console.log(`Chat reminder scheduler aktif (cek tiap 10 menit, ambang ${UNREAD_HOURS} jam).`);
}

module.exports = { startChatReminderScheduler };
