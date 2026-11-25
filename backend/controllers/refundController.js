const db = require('../config/db');
const path = require('path');
const fs = require('fs');
const { sendEmail, emailTemplate, linkWeb } = require('../utils/sendEmail');
const { logActivity } = require('../utils/activityLog');

// ── Kebijakan refund ────────────────────────────────────────────────────────
// Nilainya sengaja ditaruh di satu tempat agar mudah diubah dan agar cocok
// dengan Syarat & Ketentuan yang ditampilkan ke customer.
//
//   >= 24 jam sebelum jadwal  -> dana kembali 95% (potongan biaya administrasi 5%)
//   <  24 jam sebelum jadwal  -> hangus (0%), sesuai S&K
//   dibatalkan pihak AutoVision -> 100% berapa pun sisa waktunya
//
// Potongan 5% menutup biaya Midtrans yang sudah terpotong saat pembayaran
// (VA Rp4.000 + PPN, QRIS 0,7%, e-wallet 2% + PPN, kartu kredit 2,9% + Rp2.000)
// serta biaya transfer saat admin mengirim refund.
//
// Catatan: metode bayar VA/transfer bank TIDAK bisa direfund lewat API
// Midtrans, jadi seluruh alur ini memang dirancang manual — admin yang
// mentransfer, lalu menandai selesai beserta bukti transfernya.
const BATAS_JAM_REFUND = 24;
const POTONGAN_ADMIN_PERSEN = 5;

// Metode bayar yang secara teknis bisa direfund lewat API Midtrans. Dipakai
// hanya sebagai INFORMASI untuk admin, bukan untuk mengeksekusi refund.
const BISA_REFUND_API = ['credit_card', 'gopay', 'shopeepay', 'qris', 'dana', 'ovo', 'akulaku', 'kredivo'];

const rupiah = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`;

/**
 * Menghitung hak refund sebuah booking berdasarkan sisa waktu ke jadwal.
 * @returns {{percent:number, amount:number, eligible:boolean, note:string, hoursLeft:number}}
 */
function hitungKebijakanRefund(booking, { dibatalkanAutoVision = false } = {}) {
  const gross = Number(booking.inspection_price || 0);

  // Gabungkan tanggal + jam jadwal jadi satu titik waktu.
  const tgl = String(booking.scheduled_date instanceof Date
    ? booking.scheduled_date.toISOString().slice(0, 10)
    : booking.scheduled_date || '').slice(0, 10);
  const jam = String(booking.scheduled_time || '00:00:00').slice(0, 8);
  // Jadwal selalu dalam WIB; zona ditulis eksplisit agar hasilnya sama di
  // server mana pun (mis. server ber-zona UTC akan selisih 7 jam).
  const jadwal = new Date(`${tgl}T${jam}+07:00`);
  const hoursLeft = (jadwal.getTime() - Date.now()) / 3600000;

  if (dibatalkanAutoVision) {
    return {
      percent: 100, amount: gross, eligible: true, hoursLeft,
      note: 'Pembatalan dari pihak AutoVision — dana dikembalikan penuh.',
    };
  }
  if (hoursLeft >= BATAS_JAM_REFUND) {
    const persen = 100 - POTONGAN_ADMIN_PERSEN;
    const amount = Math.round(gross * persen / 100);
    return {
      percent: persen, amount, eligible: true, hoursLeft,
      note: `Pembatalan lebih dari ${BATAS_JAM_REFUND} jam sebelum jadwal — dana dikembalikan ${persen}% ` +
        `setelah dipotong biaya administrasi ${POTONGAN_ADMIN_PERSEN}% (${rupiah(gross - amount)}) ` +
        `untuk biaya payment gateway dan transfer.`,
    };
  }
  return {
    percent: 0, amount: 0, eligible: false, hoursLeft,
    note: `Pembatalan kurang dari ${BATAS_JAM_REFUND} jam sebelum jadwal — sesuai S&K dana tidak dikembalikan.`,
  };
}

/**
 * Membuat catatan refund untuk booking yang dibatalkan setelah dibayar.
 * Dipanggil dari cancelBooking. Selalu membuat baris di tabel `refunds`,
 * termasuk saat tidak berhak refund, supaya jejak auditnya lengkap.
 */
async function buatRefundUntukPembatalan(booking, opsi = {}) {
  const { reason = '', bank = {}, dibatalkanAutoVision = false, adminId = null, catatan = null } = opsi;
  const kebijakan = hitungKebijakanRefund(booking, { dibatalkanAutoVision });
  if (catatan) kebijakan.note = catatan;   // keterangan khusus (mis. tidak ada inspektor)
  const status = kebijakan.eligible ? 'pending' : 'not_eligible';

  await db.execute(
    `INSERT INTO refunds
       (booking_id, customer_id, gross_amount, refund_amount, refund_percent, status,
        cancel_reason, policy_note, payment_type, bank_name, bank_account_number, bank_account_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       refund_amount = VALUES(refund_amount), refund_percent = VALUES(refund_percent),
       status = VALUES(status), policy_note = VALUES(policy_note)`,
    [
      booking.id, booking.customer_id, Number(booking.inspection_price || 0),
      kebijakan.amount, kebijakan.percent, status,
      String(reason || '').slice(0, 255) || null, kebijakan.note.slice(0, 255),
      booking.payment_type || null,
      (bank.bank_name || '').toString().trim().slice(0, 60) || null,
      (bank.bank_account_number || '').toString().trim().slice(0, 40) || null,
      (bank.bank_account_name || '').toString().trim().slice(0, 100) || null,
    ]
  );

  // Admin perlu tahu ada dana yang harus ditransfer.
  if (kebijakan.eligible) {
    const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
    for (const a of admins) {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [a.id, 'Permintaan Refund Baru',
         `Booking ${booking.booking_number} dibatalkan. Dana ${rupiah(kebijakan.amount)} perlu dikembalikan ke customer.`,
         'payment', booking.id]
      );
    }
    require('../utils/emailAdmin').refundBaru(booking, kebijakan.amount, kebijakan.percent)
      .catch((e) => console.error('[refund] email admin:', e.message));
  }

  // Email rincian ke customer.
  try {
    const [[cst]] = await db.execute('SELECT name, email FROM users WHERE id = ?', [booking.customer_id]);
    if (cst?.email) {
      await sendEmail({
        to: cst.email,
        subject: kebijakan.eligible
          ? `Permintaan Refund Diterima — Booking ${booking.booking_number}`
          : `Pembatalan Booking ${booking.booking_number}`,
        html: emailTemplate({
          title: kebijakan.eligible ? 'Permintaan Refund Sedang Diproses' : 'Booking Dibatalkan',
          name: cst.name,
          lines: [kebijakan.eligible
            ? 'Booking Anda telah dibatalkan dan permintaan refund sudah kami terima dengan rincian berikut:'
            : 'Booking Anda telah dibatalkan dengan rincian berikut:'],
          info: kebijakan.eligible
            ? [
                ['Nomor booking', booking.booking_number],
                ['Total dibayar', rupiah(booking.inspection_price)],
                ...(kebijakan.percent < 100
                  ? [[`Biaya administrasi (${100 - kebijakan.percent}%)`, `− ${rupiah(Number(booking.inspection_price || 0) - kebijakan.amount)}`]]
                  : []),
                ['Dana dikembalikan', `${rupiah(kebijakan.amount)} (${kebijakan.percent}%)`],
                ['Rekening tujuan', `${bank.bank_name || '-'} ${bank.bank_account_number || ''} a.n. ${bank.bank_account_name || '-'}`],
              ]
            : [
                ['Nomor booking', booking.booking_number],
                ['Pengembalian dana', 'Tidak ada (0%)'],
              ],
          button: { label: 'Lihat Detail Booking', url: linkWeb(`/customer/booking/${booking.id}`) },
          afterLines: kebijakan.eligible
            ? [
                kebijakan.note,
                'Proses verifikasi dan transfer memakan waktu 1–3 hari kerja. Anda akan menerima email lagi beserta bukti transfer setelah dana dikirim.',
              ]
            : [
                kebijakan.note,
                'Bila Anda merasa ada kekeliruan, silakan hubungi tim kami melalui WhatsApp atau email di bawah.',
              ],
        }),
      });
    }
  } catch (e) { console.error('[refund] email pembatalan:', e.message); }

  if (adminId) {
    await logActivity(adminId, 'Membatalkan Booking Berbayar',
      `Booking ${booking.booking_number}, refund ${rupiah(kebijakan.amount)} (${kebijakan.percent}%)`);
  }
  return kebijakan;
}

// @desc    Daftar permintaan refund
// @route   GET /api/admin/refunds?status=pending
// @access  Private (Admin)
const getRefunds = async (req, res) => {
  try {
    const status = req.query.status || 'pending';
    const where = status === 'all' ? '' : 'AND r.status = ?';
    const params = status === 'all' ? [] : [status];
    const [rows] = await db.execute(
      `SELECT r.*, b.booking_number, b.scheduled_date, b.scheduled_time,
              u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone,
              adm.name AS processed_by_name
       FROM refunds r
       JOIN bookings b ON r.booking_id = b.id
       JOIN users u ON r.customer_id = u.id
       LEFT JOIN users adm ON r.processed_by = adm.id
       WHERE 1=1 ${where}
       ORDER BY r.created_at DESC`,
      params
    );
    // Tandai mana yang secara teknis bisa direfund lewat API Midtrans,
    // supaya admin tahu mana yang wajib transfer manual.
    res.json(rows.map((r) => ({
      ...r,
      refundable_via_api: BISA_REFUND_API.includes(String(r.payment_type || '').toLowerCase()),
    })));
  } catch (e) {
    console.error('[refund] getRefunds:', e.message);
    res.status(500).json({ message: 'Gagal memuat data refund.' });
  }
};

// @desc    Admin memproses refund (mulai proses / selesai / tolak)
// @route   PUT /api/admin/refunds/:id
// @access  Private (Admin)
const reviewRefund = async (req, res) => {
  try {
    const { id } = req.params;
    const action = req.body.action; // 'process' | 'complete' | 'reject'
    const adminNote = (req.body.admin_note || '').toString().trim().slice(0, 255);
    if (!['process', 'complete', 'reject'].includes(action)) {
      return res.status(400).json({ message: 'Aksi tidak valid.' });
    }

    const [rows] = await db.execute(
      `SELECT r.*, b.booking_number FROM refunds r JOIN bookings b ON r.booking_id = b.id WHERE r.id = ?`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Data refund tidak ditemukan.' });
    const rf = rows[0];

    if (['completed', 'rejected'].includes(rf.status)) {
      return res.status(400).json({ message: 'Refund ini sudah final dan tidak bisa diubah lagi.' });
    }
    if (rf.status === 'not_eligible') {
      return res.status(400).json({ message: 'Booking ini tidak berhak refund sesuai kebijakan.' });
    }
    if (action === 'complete' && !rf.bank_account_number) {
      return res.status(400).json({ message: 'Rekening tujuan belum diisi customer. Hubungi customer terlebih dahulu.' });
    }
    if (action === 'reject' && !adminNote) {
      return res.status(400).json({ message: 'Alasan penolakan wajib diisi.' });
    }

    const statusBaru = action === 'process' ? 'processing' : (action === 'complete' ? 'completed' : 'rejected');
    // Bukti transfer opsional — diunggah lewat upload.single('proof').
    const proof = req.file ? req.file.filename : null;

    await db.execute(
      `UPDATE refunds
       SET status = ?, admin_note = ?, proof_image = COALESCE(?, proof_image),
           processed_by = ?, processed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [statusBaru, adminNote || null, proof, req.user.id, id]
    );

    const judul = { processing: 'Refund Sedang Diproses', completed: 'Refund Selesai', rejected: 'Refund Ditolak' }[statusBaru];
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
      [rf.customer_id, judul,
       statusBaru === 'completed'
         ? `Dana ${rupiah(rf.refund_amount)} untuk booking ${rf.booking_number} telah ditransfer.`
         : statusBaru === 'processing'
           ? `Permintaan refund booking ${rf.booking_number} sedang kami proses.`
           : `Permintaan refund booking ${rf.booking_number} ditolak. ${adminNote}`,
       statusBaru === 'rejected' ? 'warning' : (statusBaru === 'completed' ? 'success' : 'info'),
       rf.booking_id]
    );

    try {
      const [[cst]] = await db.execute('SELECT name, email FROM users WHERE id = ?', [rf.customer_id]);
      if (cst?.email) {
        const rekTujuan = `${rf.bank_name || '-'} ${rf.bank_account_number || ''} a.n. ${rf.bank_account_name || '-'}`;
        const isi = {
          processing: {
            lines: ['Permintaan refund Anda sedang kami proses.'],
            info: [['Nomor booking', rf.booking_number], ['Nominal refund', rupiah(rf.refund_amount)], ['Rekening tujuan', rekTujuan]],
            after: ['Anda akan menerima email konfirmasi beserta bukti transfer setelah dana ditransfer.'],
          },
          completed: {
            lines: ['Dana refund Anda telah kami transfer.'],
            info: [
              ['Nomor booking', rf.booking_number],
              ['Nominal refund', rupiah(rf.refund_amount)],
              ['Rekening tujuan', rekTujuan],
              ...(adminNote ? [['Catatan', adminNote]] : []),
            ],
            after: [
              'Dana biasanya masuk dalam 1×24 jam tergantung bank penerima.',
              ...(proof || rf.proof_image ? ['Bukti transfer terlampir di bawah.'] : []),
            ],
          },
          rejected: {
            lines: ['Permintaan refund Anda tidak dapat kami setujui.'],
            info: [['Nomor booking', rf.booking_number], ['Alasan', adminNote || '-']],
            after: ['Silakan hubungi tim kami melalui WhatsApp atau email di bawah bila ingin menanyakan lebih lanjut.'],
          },
        }[statusBaru];
        // Bukti transfer disisipkan sebagai gambar inline (CID). File di folder
        // uploads diproteksi JWT, jadi URL biasa tidak akan tampil di email.
        const namaBukti = proof || rf.proof_image;
        const jalurBukti = namaBukti ? path.join(__dirname, '..', 'uploads', namaBukti) : null;
        const adaBukti = statusBaru === 'completed' && jalurBukti && fs.existsSync(jalurBukti);

        await sendEmail({
          to: cst.email,
          subject: `${judul} — Booking ${rf.booking_number}`,
          html: emailTemplate({
            title: judul,
            name: cst.name,
            lines: isi.lines,
            info: isi.info,
            button: { label: 'Lihat Detail Booking', url: linkWeb(`/customer/booking/${rf.booking_id}`) },
            afterLines: isi.after,
            ...(adaBukti ? { image: { cid: 'buktitransfer', caption: 'Bukti Transfer' } } : {}),
          }),
          ...(adaBukti
            ? { attachments: [{ filename: namaBukti, path: jalurBukti, cid: 'buktitransfer' }] }
            : {}),
        });
      }
    } catch (e) { console.error('[refund] email review:', e.message); }

    await logActivity(req.user?.id, `Refund: ${judul}`,
      `Booking ${rf.booking_number} — ${rupiah(rf.refund_amount)}${adminNote ? ` (${adminNote})` : ''}`);

    res.json({ message: `${judul}.`, status: statusBaru });
  } catch (e) {
    console.error('[refund] reviewRefund:', e.message);
    res.status(500).json({ message: 'Gagal memproses refund.' });
  }
};

module.exports = {
  POTONGAN_ADMIN_PERSEN,
  BATAS_JAM_REFUND,
  hitungKebijakanRefund,
  buatRefundUntukPembatalan,
  getRefunds,
  reviewRefund,
};
