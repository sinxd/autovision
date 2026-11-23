const db = require('../config/db');
// Aman: bila walletController belum ada, fitur admin lain tetap jalan.
let creditInspectorEarning = async () => {};
let sapaanInspektor = async () => {};
try { ({ sapaanInspektor } = require('../utils/autoChat')); }
catch (e) { console.error('[admin] autoChat tidak dimuat:', e.message); }
try { ({ creditInspectorEarning } = require('./walletController')); } catch (e) { console.error('[admin] walletController tidak dimuat:', e.message); }
const { sendEmail, emailTemplate, jadwalEmail, linkWeb } = require('../utils/sendEmail');
const { logActivity } = require('../utils/activityLog');
const bcrypt = require('bcryptjs');
const { cekPassword, buatPasswordAcak } = require('../utils/password');
const { formatTanggal } = require('../utils/tanggal');
const { cekTelepon } = require('../utils/telepon');
const { nonaktifkanKotaTanpaInspektor } = require('../utils/kotaLayanan');
const { buatRefundUntukPembatalan } = require('./refundController');

// @desc    Update booking schedule or assignment
// @route   PUT /api/admin/bookings/:id
// @access  Private (Admin)
const updateBookingAdmin = async (req, res) => {
  const { scheduled_date, scheduled_time, inspector_id, status, payment_status, reschedule_reason } = req.body;
  const booking_id = req.params.id;

  try {
    let updateFields = [];
    let params = [];

    // ── Usulan jadwal ulang ────────────────────────────────────────────────
    // Perubahan jadwal oleh admin TIDAK langsung berlaku. Jadwal baru disimpan
    // sebagai usulan (pending_date/pending_time) dan booking masuk status
    // 'reschedule_pending' sampai customer menyetujuinya. Status sebelumnya
    // disimpan di prev_status agar dapat dipulihkan bila customer setuju.
    const [curSched] = await db.execute(
      'SELECT scheduled_date, scheduled_time, status, customer_id, booking_number FROM bookings WHERE id = ?',
      [booking_id]
    );
    const bkSched = curSched[0] || {};
    const tglLama = bkSched.scheduled_date
      ? new Date(bkSched.scheduled_date).toISOString().split('T')[0] : '';
    const jamLama = String(bkSched.scheduled_time || '').substring(0, 5);
    const tglBaru = scheduled_date ? String(scheduled_date).split('T')[0] : '';
    const jamBaru = String(scheduled_time || '').substring(0, 5);
    const jadwalBerubah =
      (tglBaru && tglBaru !== tglLama) || (jamBaru && jamBaru !== jamLama);

    let usulanJadwal = false;
    if (curSched.length === 0) return res.status(404).json({ message: 'Booking not found' });
    if (jadwalBerubah && !['completed', 'cancelled'].includes(bkSched.status)) {
      // Usulan jadwal harus masuk akal: tidak di masa lalu & di jam operasional.
      const tglCek = tglBaru || tglLama;
      const jamCek = jamBaru || jamLama;
      const hariIni = new Date(); hariIni.setHours(0, 0, 0, 0);
      const tglUsul = new Date(`${tglCek}T00:00:00`);
      if (isNaN(tglUsul.getTime()) || tglUsul < hariIni) {
        return res.status(400).json({ message: 'Tanggal jadwal ulang tidak boleh di masa lalu.' });
      }
      const jamUsul = parseInt(String(jamCek).slice(0, 2), 10);
      if (isNaN(jamUsul) || jamUsul < 8 || jamUsul > 16) {
        return res.status(400).json({ message: 'Jam jadwal ulang harus di jam operasional (08:00–16:00).' });
      }
      usulanJadwal = true;
      updateFields.push('pending_date = ?');    params.push(tglBaru || tglLama);
      updateFields.push('pending_time = ?');    params.push(jamBaru || jamLama);
      updateFields.push('reschedule_reason = ?'); params.push((reschedule_reason || '').toString().trim() || null);
      if (bkSched.status !== 'reschedule_pending') {
        updateFields.push('prev_status = ?'); params.push(bkSched.status);
      }
      updateFields.push("status = 'reschedule_pending'");
      // Pengingat untuk jadwal lama tidak lagi relevan.
      updateFields.push('reminder_h1_sent = 0');
      updateFields.push('reminder_soon_sent = 0');
    }
    let notifyNewInspector = null;
    if (inspector_id) { 
        // Cegah jadwal bentrok inspektor: tentukan tanggal & jam efektif
        const [cur] = await db.execute(
          'SELECT scheduled_date, scheduled_time, status, inspector_id, payment_status, city_id, rejected_by FROM bookings WHERE id = ?',
          [booking_id]
        );
        const kotaBooking = cur[0]?.city_id;
        if (cur.length === 0) return res.status(404).json({ message: 'Booking not found' });

        // Prepaid: inspektor hanya boleh ditugaskan setelah booking DIBAYAR,
        // agar inspektor tidak pernah bekerja untuk booking yang belum lunas.
        if (cur[0].payment_status !== 'paid') {
          return res.status(402).json({
            code: 'PAYMENT_REQUIRED',
            message: 'Booking belum dibayar. Inspektor hanya bisa ditugaskan setelah customer menyelesaikan pembayaran.'
          });
        }

        const effDate = scheduled_date || cur[0].scheduled_date;
        let effTime = scheduled_time || cur[0].scheduled_time;
        if (effTime && effTime.length === 5) effTime = `${effTime}:00`;

        // ── Inspektor harus bertugas di kota booking ──────────────────────
        // Tanpa ini, inspektor Surabaya dapat ditugaskan ke booking di Jakarta.
        // city_id inspektor yang masih NULL dianggap "belum ditentukan" dan
        // tetap diizinkan, agar data lama tidak terhalang.
        const [insp] = await db.execute(
          'SELECT u.name, u.city_id, c.name AS city_name FROM users u LEFT JOIN cities c ON c.id = u.city_id WHERE u.id = ? AND u.role = "inspector"',
          [inspector_id]
        );
        if (insp.length === 0) {
          return res.status(400).json({ message: 'Inspektor tidak ditemukan.' });
        }
        if (insp[0].city_id && String(insp[0].city_id) !== String(kotaBooking)) {
          const [kb] = await db.execute('SELECT name FROM cities WHERE id = ?', [kotaBooking]);
          return res.status(409).json({
            message: `${insp[0].name} bertugas di ${insp[0].city_name || 'kota lain'}, sedangkan inspeksi ini berada di ${kb[0]?.name || 'kota tersebut'}. Pilih inspektor yang bertugas di kota yang sama.`
          });
        }

        // Ambil seluruh tugas aktif inspektor pada tanggal tersebut sekaligus,
        // untuk memeriksa tiga hal: jadwal identik, jeda antar inspeksi, dan
        // kuota harian.
        const [tugasHariItu] = await db.execute(
          `SELECT booking_number, scheduled_time FROM bookings
           WHERE inspector_id = ? AND scheduled_date = ?
           AND id != ? AND status NOT IN ('cancelled', 'completed')`,
          [inspector_id, effDate, booking_id]
        );

        const keMenit = (t) => {
          const [h, m] = String(t || '00:00').split(':').map(Number);
          return (h || 0) * 60 + (m || 0);
        };
        const menitBaru = keMenit(effTime);

        // (a) Jadwal persis sama
        const bentrok = tugasHariItu.find(t => keMenit(t.scheduled_time) === menitBaru);
        if (bentrok) {
          return res.status(409).json({
            message: `Inspektor sudah memiliki tugas lain (${bentrok.booking_number}) pada jadwal yang sama. Pilih inspektor lain atau ubah jadwal.`
          });
        }

        // (b) Jeda minimum antar inspeksi: satu inspeksi memerlukan waktu
        // pengerjaan dan perjalanan antar lokasi, sehingga jadwal yang terlalu
        // berdekatan tidak realistis.
        const JEDA_MENIT = 120;
        const terlaluDekat = tugasHariItu.find(
          t => Math.abs(keMenit(t.scheduled_time) - menitBaru) < JEDA_MENIT
        );
        if (terlaluDekat) {
          return res.status(409).json({
            message: `Jadwal terlalu berdekatan dengan tugas ${terlaluDekat.booking_number} (pukul ${String(terlaluDekat.scheduled_time).slice(0,5)}). Diperlukan jeda minimal ${JEDA_MENIT / 60} jam antar inspeksi.`
          });
        }

        // (c) Kuota harian inspektor
        const MAKS_TUGAS_HARIAN = 4;
        if (tugasHariItu.length >= MAKS_TUGAS_HARIAN) {
          return res.status(409).json({
            message: `Inspektor sudah memiliki ${tugasHariItu.length} tugas pada tanggal tersebut (maksimal ${MAKS_TUGAS_HARIAN} per hari). Pilih inspektor lain atau ubah tanggal.`
          });
        }

        updateFields.push('inspector_id = ?'); 
        params.push(inspector_id);
        // Penugasan baru perlu DITERIMA inspektor dulu sebelum "Terkonfirmasi".
        // Maka inspector_accepted di-reset ke 0; status TIDAK langsung confirmed.
        if (String(cur[0]?.inspector_id || '') !== String(inspector_id)) {
            updateFields.push('inspector_accepted = 0');
            notifyNewInspector = inspector_id;
        }
    }
    // Saat ada usulan jadwal, status sudah diset 'reschedule_pending' di atas;
    // status dari form diabaikan agar tidak saling menimpa.
    let statusBaru = status && !usulanJadwal ? status : null;
    // Inspektor diganti pada booking yang sudah "Terkonfirmasi": inspektor baru
    // belum menerima tugas, jadi status kembali ke pending sampai ia menerima.
    if (notifyNewInspector && !usulanJadwal && (statusBaru || bkSched.status) === 'confirmed') {
      statusBaru = 'pending';
    }
    if (statusBaru) { updateFields.push('status = ?'); params.push(statusBaru); }
    // Efek samping (notifikasi, refund, fee) hanya dijalankan bila status
    // BENAR-BENAR berubah. Form edit selalu mengirim status saat ini, sehingga
    // tanpa pengecekan ini setiap penyimpanan mengirim notifikasi berulang.
    const statusBerubah = !!statusBaru && statusBaru !== bkSched.status;
    // Catatan: status pembayaran TIDAK lagi diubah manual oleh admin
    // (otomatis lewat Midtrans).

    if (updateFields.length === 0) return res.status(400).json({ message: 'No fields to update' });

    params.push(booking_id);
    await db.execute(`UPDATE bookings SET ${updateFields.join(', ')} WHERE id = ?`, params);

    // Inspeksi yang sedang dikerjakan ikut berpindah ke inspektor baru, agar
    // inspektor baru dapat melanjutkan pengisian formulir.
    if (notifyNewInspector) {
      await db.execute(
        "UPDATE inspections SET inspector_id = ?, deadline_at = IF(status = 'in_progress', DATE_ADD(NOW(), INTERVAL 24 HOUR), deadline_at), deadline_reminded = 0, late_notified = 0 WHERE booking_id = ? AND status IN ('pending', 'in_progress')",
        [notifyNewInspector, booking_id]
      );
    }

    // Beri tahu inspektor yang baru ditugaskan untuk MENERIMA tugas.
    if (notifyNewInspector) {
      try {
        const [bk] = await db.execute('SELECT booking_number FROM bookings WHERE id = ?', [booking_id]);
        await db.execute(
          'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
          [notifyNewInspector, 'Tugas Inspeksi Baru',
           `Anda mendapat tugas inspeksi ${bk[0]?.booking_number || ''}. Silakan Terima atau Tolak tugas ini.`,
           'new_assignment', booking_id]
        );
      } catch (e) { console.error('[notify inspector]', e.message); }
    }

    // Sinkronkan status inspeksi bila admin mengubah status booking lewat Edit.
    // Ini penting agar laporan customer ikut terbuka (gating ada di status inspeksi).
    if (statusBerubah && statusBaru === 'completed') {
      await db.execute(
        'UPDATE inspections SET status = "completed", completed_at = CURRENT_TIMESTAMP WHERE booking_id = ? AND status <> "completed"',
        [booking_id]
      );
      // Beri tahu customer bahwa laporan sudah tersedia
      const [b] = await db.execute(
        `SELECT b.customer_id, b.booking_number, b.inspector_id, b.vehicle_type,
                COALESCE(CONCAT(cb.name, ' ', cm.name), vcat.name, 'kendaraan Anda') AS vehicle_label
         FROM bookings b
         LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
         LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
         LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
         WHERE b.id = ?`,
        [booking_id]
      );
      if (b.length > 0) {
        await db.execute(
          'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
          [b[0].customer_id, 'Inspeksi Selesai',
           `Laporan inspeksi untuk ${b[0].vehicle_label} (${b[0].booking_number}) telah tersedia.`,
           'success', booking_id]
        );
        // Fase 7 (#34): kredit fee ke saldo inspektor (idempotent).
        await creditInspectorEarning(b[0].inspector_id, booking_id, b[0].vehicle_type);
      }
    } else if (statusBerubah && (statusBaru === 'in_progress' || statusBaru === 'pending_review')) {
      // Jaga konsistensi bila status diturunkan kembali
      await db.execute(
        'UPDATE inspections SET status = ? WHERE booking_id = ? AND status = "completed"',
        [statusBaru, booking_id]
      );
    } else if (statusBerubah && statusBaru === 'cancelled') {
      // Beri tahu customer bahwa booking dibatalkan admin
      try {
        const reason = (req.body.cancel_reason || '').toString().trim().slice(0, 255);
        const [b] = await db.execute(
          `SELECT b.*, COALESCE(b.inspection_price, vcat.price, cb.inspection_price, 0) AS inspection_price
           FROM bookings b
           LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
           LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
           WHERE b.id = ?`,
          [booking_id]
        );
        if (b.length > 0) {
          // Booking yang SUDAH DIBAYAR menimbulkan kewajiban pengembalian dana.
          // Dibatalkan pihak AutoVision -> refund 100%. Baris refund dibuat agar
          // muncul di halaman Refund admin & di detail booking customer
          // (customer diminta melengkapi rekening tujuan dari halaman tsb).
          if (b[0].payment_status === 'paid') {
            await db.execute(
              "UPDATE bookings SET payment_status = 'refund_pending' WHERE id = ?",
              [booking_id]
            );
            try {
              await buatRefundUntukPembatalan(b[0], {
                reason: reason || 'Dibatalkan oleh admin AutoVision',
                dibatalkanAutoVision: true,
                adminId: req.user?.id,
              });
            } catch (e) { console.error('[admin] buat refund:', e.message); }
            await db.execute(
              'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
              [b[0].customer_id, 'Pengembalian Dana Diproses',
               `Booking ${b[0].booking_number} dibatalkan. Dana Anda dikembalikan penuh — mohon lengkapi rekening tujuan di halaman detail booking.`,
               'info', booking_id]
            );
          }
          await db.execute(
            'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
            [b[0].customer_id, 'Booking Dibatalkan',
             `Booking ${b[0].booking_number} dibatalkan oleh admin.${reason ? ' Alasan: ' + reason : ''}`,
             'warning', booking_id]
          );
          if (b[0].inspector_id) {
            await db.execute(
              'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
              [b[0].inspector_id, 'Jadwal Inspeksi Dibatalkan',
               `Booking ${b[0].booking_number} yang ditugaskan kepada Anda dibatalkan oleh admin.`,
               'warning', booking_id]
            );
          }
        }
      } catch (e) { console.error('[notify cancel]', e.message); }
    }

    // Sapaan otomatis dari inspektor kepada customer begitu ditugaskan, agar
    // percakapan tidak diawali dari ruang kosong.
    if (notifyNewInspector) {
      await sapaanInspektor(booking_id, notifyNewInspector);
    }

    // Beri tahu customer bila ada usulan jadwal baru yang menunggu persetujuan.
    if (usulanJadwal && bkSched.customer_id) {
      try {
        await db.execute(
          'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
          [bkSched.customer_id, 'Usulan Jadwal Ulang',
           `Admin mengusulkan jadwal baru untuk booking ${bkSched.booking_number}: ${formatTanggal(tglBaru || tglLama)} pukul ${jamBaru || jamLama}. Mohon konfirmasi persetujuan Anda.`,
           'warning', booking_id]
        );
      } catch (e) { console.error('[notify reschedule]', e.message); }
    }

    await logActivity(req.user?.id, 'Memperbarui Booking',
      `Memperbarui data booking ID ${req.params.id}`);

    res.json({
      message: usulanJadwal
        ? 'Usulan jadwal ulang dikirim. Menunggu konfirmasi customer.'
        : 'Booking updated successfully',
      status: usulanJadwal ? 'reschedule_pending' : undefined
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Assign inspector to booking (legacy/shortcut)
const assignInspector = async (req, res) => {
  const { inspector_id } = req.body;
  const booking_id = req.params.id;

  try {
    // Check if inspector exists and is actually an inspector
    const [inspectors] = await db.execute('SELECT id FROM users WHERE id = ? AND role = "inspector"', [inspector_id]);
    if (inspectors.length === 0) {
      return res.status(404).json({ message: 'Inspector not found or invalid role' });
    }

    // Ambil jadwal booking yang akan ditugaskan
    const [target] = await db.execute(
      'SELECT scheduled_date, scheduled_time, city_id, payment_status, status FROM bookings WHERE id = ?',
      [booking_id]
    );
    if (target.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }
    // Aturan sama dengan updateBookingAdmin: hanya booking LUNAS yang masih aktif.
    if (target[0].payment_status !== 'paid') {
      return res.status(402).json({
        code: 'PAYMENT_REQUIRED',
        message: 'Booking belum dibayar. Inspektor hanya bisa ditugaskan setelah customer menyelesaikan pembayaran.'
      });
    }
    if (['cancelled', 'completed', 'pending_review'].includes(target[0].status)) {
      return res.status(409).json({ message: 'Booking ini tidak dapat ditugaskan ulang pada status saat ini.' });
    }

    // Inspektor harus bertugas di kota booking (lihat updateBooking).
    const [insp2] = await db.execute(
      'SELECT u.name, u.city_id, c.name AS city_name FROM users u LEFT JOIN cities c ON c.id = u.city_id WHERE u.id = ? AND u.role = "inspector"',
      [inspector_id]
    );
    if (insp2.length === 0) {
      return res.status(400).json({ message: 'Inspektor tidak ditemukan.' });
    }
    if (insp2[0].city_id && String(insp2[0].city_id) !== String(target[0].city_id)) {
      const [kb2] = await db.execute('SELECT name FROM cities WHERE id = ?', [target[0].city_id]);
      return res.status(409).json({
        message: `${insp2[0].name} bertugas di ${insp2[0].city_name || 'kota lain'}, sedangkan inspeksi ini berada di ${kb2[0]?.name || 'kota tersebut'}. Pilih inspektor yang bertugas di kota yang sama.`
      });
    }

    // Aturan penugasan sama dengan updateBooking: bentrok jadwal, jeda antar
    // inspeksi, dan kuota harian inspektor.
    const [tugasHariItu] = await db.execute(
      `SELECT booking_number, scheduled_time FROM bookings
       WHERE inspector_id = ? AND scheduled_date = ?
       AND id != ? AND status NOT IN ('cancelled', 'completed')`,
      [inspector_id, target[0].scheduled_date, booking_id]
    );
    const keMenit = (t) => {
      const [h, m] = String(t || '00:00').split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const menitBaru = keMenit(target[0].scheduled_time);

    const bentrok = tugasHariItu.find(t => keMenit(t.scheduled_time) === menitBaru);
    if (bentrok) {
      return res.status(409).json({
        message: `Inspektor sudah memiliki tugas lain (${bentrok.booking_number}) pada jadwal yang sama. Pilih inspektor lain atau ubah jadwal.`
      });
    }

    const JEDA_MENIT = 120;
    const terlaluDekat = tugasHariItu.find(
      t => Math.abs(keMenit(t.scheduled_time) - menitBaru) < JEDA_MENIT
    );
    if (terlaluDekat) {
      return res.status(409).json({
        message: `Jadwal terlalu berdekatan dengan tugas ${terlaluDekat.booking_number} (pukul ${String(terlaluDekat.scheduled_time).slice(0,5)}). Diperlukan jeda minimal ${JEDA_MENIT / 60} jam antar inspeksi.`
      });
    }

    const MAKS_TUGAS_HARIAN = 4;
    if (tugasHariItu.length >= MAKS_TUGAS_HARIAN) {
      return res.status(409).json({
        message: `Inspektor sudah memiliki ${tugasHariItu.length} tugas pada tanggal tersebut (maksimal ${MAKS_TUGAS_HARIAN} per hari). Pilih inspektor lain atau ubah tanggal.`
      });
    }

    await db.execute(
      'UPDATE bookings SET inspector_id = ?, inspector_accepted = 0 WHERE id = ?',
      [inspector_id, booking_id]
    );

    // Create notification for customer
    const [bookings] = await db.execute('SELECT customer_id, booking_number FROM bookings WHERE id = ?', [booking_id]);
    const booking = bookings[0];

    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
      [booking.customer_id, 'Inspektor Sedang Dikonfirmasi', `Inspektor telah ditugaskan untuk booking ${booking.booking_number} dan sedang mengonfirmasi tugas.`, 'booking_update', booking_id]
    );

    // Create notification for inspector (perlu menerima tugas dulu)
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
      [inspector_id, 'Tugas Inspeksi Baru', `Anda mendapat tugas inspeksi baru: ${booking.booking_number}. Silakan Terima atau Tolak.`, 'new_assignment', booking_id]
    );

    // Sapaan otomatis dari inspektor kepada customer (lihat utils/autoChat.js)
    await sapaanInspektor(booking_id, inspector_id);

    // Email ke customer: inspektor sudah ditugaskan (fail-safe)
    try {
      const [rows] = await db.execute(
        `SELECT u.name, u.email, b.scheduled_date, b.scheduled_time, b.address,
                c.name AS city_name, ins.name AS inspector_name
         FROM bookings b JOIN users u ON b.customer_id = u.id
         LEFT JOIN cities c ON b.city_id = c.id
         LEFT JOIN users ins ON ins.id = ?
         WHERE b.id = ?`,
        [inspector_id, booking_id]
      );
      if (rows.length > 0 && rows[0].email) {
        await sendEmail({
          to: rows[0].email,
          subject: `Inspektor Ditugaskan — Booking ${booking.booking_number}`,
          html: emailTemplate({
            title: 'Inspektor Telah Ditugaskan',
            name: rows[0].name,
            lines: ['Pembayaran Anda sudah kami terima dan inspektor telah ditugaskan untuk booking Anda.'],
            info: [
              ['Nomor booking', booking.booking_number],
              ['Inspektor', rows[0].inspector_name || '-'],
              ['Jadwal inspeksi', jadwalEmail(rows[0].scheduled_date, rows[0].scheduled_time)],
              ['Lokasi', [rows[0].city_name, rows[0].address].filter(Boolean).join(' — ') || '-'],
            ],
            button: { label: 'Lihat Detail Booking', url: linkWeb(`/customer/booking/${booking_id}`) },
            afterLines: [
              'Inspektor akan mengonfirmasi tugas ini dan dapat menghubungi Anda melalui fitur chat di website.',
              'Mohon pastikan kendaraan dan dokumennya (STNK/BPKB) tersedia di lokasi sesuai jadwal.',
            ],
          }),
        });
      }
    } catch (e) {
      console.error('[email] assignInspector:', e.message);
    }

    await logActivity(req.user?.id, 'Menugaskan Inspektor',
      `Menugaskan inspektor (ID ${inspector_id}) ke booking ID ${booking_id}`);

    res.json({ message: 'Inspector assigned successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all users for management
// @route   GET /api/admin/users
// @access  Private (Admin)
const getAllUsers = async (req, res) => {
  const { role } = req.query;
  try {
    let query = 'SELECT id, name, email, role, phone, avatar, is_active, created_at, city_id, ' +
      '(SELECT c.name FROM cities c WHERE c.id = users.city_id) AS city_name, ' +
      '(SELECT ROUND(AVG(rating),1) FROM inspector_reviews r WHERE r.inspector_id = users.id) AS avg_rating, ' +
      '(SELECT COUNT(*) FROM inspector_reviews r WHERE r.inspector_id = users.id) AS review_count ' +
      'FROM users WHERE role != "admin"';
    let params = [];
    
    if (role) {
      query += ' AND role = ?';
      params.push(role);
    }
    
    const [users] = await db.execute(query, params);
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Toggle user status
// @route   PUT /api/admin/users/:id/status
// @access  Private (Admin)
const toggleUserStatus = async (req, res) => {
  try {
    if (Number(req.params.id) === Number(req.user.id)) {
      return res.status(400).json({ message: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
    }
    const [users] = await db.execute('SELECT is_active FROM users WHERE id = ?', [req.params.id]);
    if (users.length === 0) return res.status(404).json({ message: 'User not found' });
    
    const newStatus = !users[0].is_active;
    await db.execute('UPDATE users SET is_active = ? WHERE id = ?', [newStatus, req.params.id]);
    await nonaktifkanKotaTanpaInspektor();
    
    res.json({ message: `User status updated to ${newStatus ? 'active' : 'inactive'}` });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// @desc    Create new user
// @route   POST /api/admin/users
// @access  Private (Admin)
const createUser = async (req, res) => {
  const { name, email, password, role, phone, city_id } = req.body;
  try {
    if (!String(name || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())) {
      return res.status(400).json({ message: 'Nama dan email yang valid wajib diisi.' });
    }
    if (!['customer', 'inspector', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Role tidak valid.' });
    }
    const salahPassword = cekPassword(password);
    if (salahPassword) return res.status(400).json({ message: salahPassword });
    const telepon = cekTelepon(phone);
    if (telepon.pesan) return res.status(400).json({ message: telepon.pesan });
    const [existing] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) return res.status(400).json({ message: 'Email already exists' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Akun yang dibuat admin langsung terverifikasi. Tanpa is_verified = 1,
    // login ditolak ("Email belum diverifikasi") karena kolomnya default 0
    // dan akun ini tidak pernah menerima email verifikasi.
    await db.execute(
      'INSERT INTO users (name, email, password, role, phone, city_id, is_verified) VALUES (?, ?, ?, ?, ?, ?, 1)',
      [String(name).trim(), String(email).trim(), hashedPassword, role, telepon.nomor, role === 'inspector' ? (city_id || null) : null]
    );

    res.status(201).json({ message: 'User created successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update user
// @route   PUT /api/admin/users/:id
// @access  Private (Admin)
const updateUser = async (req, res) => {
  const { name, email, role, phone, password, city_id } = req.body;
  const userId = req.params.id;
  try {
    if (!['customer', 'inspector', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Role tidak valid.' });
    }
    if (Number(userId) === Number(req.user.id) && role !== 'admin') {
      return res.status(400).json({ message: 'Anda tidak dapat mengubah role akun Anda sendiri.' });
    }
    if (password) {
      const salahPassword = cekPassword(password);
      if (salahPassword) return res.status(400).json({ message: salahPassword });
    }
    const telepon = cekTelepon(phone);
    if (telepon.pesan) return res.status(400).json({ message: telepon.pesan });
    // Kota bertugas hanya berlaku untuk inspektor.
    let query = 'UPDATE users SET name = ?, email = ?, role = ?, phone = ?, city_id = ?';
    let params = [name, email, role, telepon.nomor, role === 'inspector' ? (city_id || null) : null];

    if (password) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      query += ', password = ?';
      params.push(hashedPassword);
    }

    query += ' WHERE id = ?';
    params.push(userId);

    await db.execute(query, params);
    await nonaktifkanKotaTanpaInspektor(); // inspektor pindah kota / ganti role
    res.json({ message: 'User updated successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete user
// @route   DELETE /api/admin/users/:id
// @access  Private (Admin)
const deleteUser = async (req, res) => {
  try {
    const id = req.params.id;
    // Cek riwayat terkait -> jangan hapus kalau ada (jaga integritas data)
    const [[bk]] = await db.execute(
      'SELECT COUNT(*) AS n FROM bookings WHERE customer_id = ? OR inspector_id = ?', [id, id]
    );
    let insN = 0;
    try {
      const [[ins]] = await db.execute('SELECT COUNT(*) AS n FROM inspections WHERE inspector_id = ?', [id]);
      insN = ins.n;
    } catch (e) { /* tabel inspections opsional */ }
    if ((bk.n || 0) + insN > 0) {
      return res.status(400).json({
        message: `User tidak bisa dihapus karena masih punya riwayat (${bk.n} booking, ${insN} inspeksi). ` +
                 `Nonaktifkan saja user ini agar datanya tetap aman.`
      });
    }
    // Bersihkan data transient (notifikasi) lalu hapus
    try { await db.execute('DELETE FROM notifications WHERE user_id = ?', [id]); } catch (e) {}
    await db.execute('DELETE FROM users WHERE id = ?', [id]);
    await nonaktifkanKotaTanpaInspektor();
    await logActivity(req.user?.id, 'Menghapus User', `Menghapus user ID ${id}`);
    res.json({ message: 'User berhasil dihapus.' });
  } catch (error) {
    // Jaring pengaman: bila masih ada relasi lain (chat, dll.)
    if (error && (error.code === 'ER_ROW_IS_REFERENCED_2' || /foreign key/i.test(error.message || ''))) {
      return res.status(400).json({
        message: 'User memiliki data terkait sehingga tidak bisa dihapus. Nonaktifkan saja user ini.'
      });
    }
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get dashboard statistics
// @route   GET /api/admin/stats
// @access  Private (Admin)
const getStats = async (req, res) => {
  try {
    const [totalBookings] = await db.execute('SELECT COUNT(*) as count FROM bookings');
    const [pendingBookings] = await db.execute('SELECT COUNT(*) as count FROM bookings WHERE status = "pending"');
    const [completedBookings] = await db.execute('SELECT COUNT(*) as count FROM bookings WHERE status = "completed"');
    const [totalCustomers] = await db.execute('SELECT COUNT(*) as count FROM users WHERE role = "customer"');
    const [totalInspectors] = await db.execute('SELECT COUNT(*) as count FROM users WHERE role = "inspector"');

    // Aktivitas terbaru dari notifikasi. Notifikasi yang sama persis (mis. pengingat
    // jadwal yang dikirim ke customer dan inspektor sekaligus) cukup ditampilkan sekali.
    const [recentActivities] = await db.execute(`
      SELECT n.title, n.message, MAX(n.created_at) AS created_at
      FROM notifications n
      GROUP BY n.title, n.message
      ORDER BY created_at DESC
      LIMIT 5
    `);

    // Jumlah booking per bulan, 12 BULAN TERAKHIR.
    // Pengelompokan memakai tahun+bulan; tanpa itu, Januari dari tahun berbeda
    // akan tergabung menjadi satu batang begitu data melewati satu tahun.
    const [chartData] = await db.execute(`
      SELECT DATE_FORMAT(created_at, '%b %y') AS name, COUNT(*) AS total
      FROM bookings
      WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
      GROUP BY YEAR(created_at), MONTH(created_at), name
      ORDER BY YEAR(created_at), MONTH(created_at)
    `);

    // Pendapatan per bulan (hanya booking yang sudah dibayar), 12 bulan terakhir.
    // Rumus harga DISAMAKAN dengan yang dipakai di seluruh sistem:
    //   harga booking -> harga kategori/paket -> harga merek.
    // Sebelumnya harga kategori terlewat, sehingga booking yang inspection_price
    // -nya kosong dihitung memakai harga merek dan pendapatan menjadi keliru.
    const [revenueData] = await db.execute(`
      SELECT DATE_FORMAT(b.created_at, '%b %y') AS name,
             SUM(COALESCE(b.inspection_price, vcat.price, cb.inspection_price, 0)) AS total
      FROM bookings b
      LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
      LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
      WHERE b.payment_status = 'paid'
        AND b.created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
      GROUP BY YEAR(b.created_at), MONTH(b.created_at), name
      ORDER BY YEAR(b.created_at), MONTH(b.created_at)
    `);

    // Total pendapatan keseluruhan (booking berstatus lunas).
    // Booking yang dibatalkan dalam keadaan lunas berstatus 'refund_pending',
    // sehingga otomatis tidak ikut terhitung di sini.
    const [revenueTotal] = await db.execute(`
      SELECT COALESCE(SUM(COALESCE(b.inspection_price, vcat.price, cb.inspection_price, 0)), 0) AS total
      FROM bookings b
      LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
      LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
      WHERE b.payment_status = 'paid'
    `);

    // Distribusi status booking (untuk pie chart)
    const [statusDist] = await db.execute(`
      SELECT status as name, COUNT(*) as value
      FROM bookings
      GROUP BY status
    `);

    res.json({
      summary: [
        { title: "Total Booking", value: totalBookings[0].count, role: 'all' },
        { title: "Pending", value: pendingBookings[0].count, role: 'pending' },
        { title: "Selesai", value: completedBookings[0].count, role: 'completed' },
        { title: "Total Customer", value: totalCustomers[0].count, role: 'customer' },
        { title: "Total Inspektor", value: totalInspectors[0].count, role: 'inspector' }
      ],
      totalRevenue: Number(revenueTotal[0].total) || 0,
      recentActivities,
      chartData,
      revenueData: revenueData.map(r => ({ name: r.name, total: Number(r.total) || 0 })),
      statusDist
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all contact messages
// @route   GET /api/admin/contact-messages
// @access  Private (Admin)
const getContactMessages = async (req, res) => {
  try {
    const [messages] = await db.execute('SELECT * FROM contact_messages ORDER BY created_at DESC');
    res.json(messages);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete a contact message
// @route   DELETE /api/admin/contact-messages/:id
// @access  Private (Admin)
const deleteContactMessage = async (req, res) => {
  try {
    await db.execute('DELETE FROM contact_messages WHERE id = ?', [req.params.id]);
    res.json({ message: 'Pesan berhasil dihapus' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Ambil daftar log aktivitas (audit trail)
// @route   GET /api/admin/activity-logs
// @access  Private (Admin)
const getActivityLogs = async (req, res) => {
  try {
    const [logs] = await db.execute(
      `SELECT a.id, a.action, a.detail, a.created_at,
              u.name AS user_name, u.role AS user_role
       FROM activity_logs a
       LEFT JOIN users u ON a.user_id = u.id
       ORDER BY a.created_at DESC
       LIMIT 200`
    );
    res.json(logs);
  } catch (error) {
    // Bila tabel belum dibuat, kembalikan daftar kosong agar UI tidak error.
    console.error('[getActivityLogs]', error.message);
    res.json([]);
  }
};

// #32 Jadwal seorang inspektor (untuk admin cek bentrok saat menugaskan)
const getInspectorSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.execute(
      `SELECT b.id, b.booking_number, b.scheduled_date, b.scheduled_time, b.status,
              COALESCE(vcat.name, CONCAT(cb.name,' ',cm.name), 'Kendaraan') AS label
       FROM bookings b
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
       WHERE b.inspector_id = ? AND b.status NOT IN ('cancelled','completed')
         AND b.scheduled_date >= CURDATE()
       ORDER BY b.scheduled_date ASC`,
      [id]
    );
    res.json(rows);
  } catch (e) {
    console.error('[admin] getInspectorSchedule:', e.message);
    res.status(500).json({ message: 'Gagal memuat jadwal inspektor.' });
  }
};

// Admin reset password user (bantu user yang lupa password)
const resetUserPassword = async (req, res) => {
  try {
    const id = req.params.id;
    let newPass = (req.body.password || '').toString().trim();
    if (!newPass) newPass = buatPasswordAcak(); // generate bila kosong (selalu memenuhi aturan password)
    const salahPassword = cekPassword(newPass);
    if (salahPassword) return res.status(400).json({ message: salahPassword });
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(newPass, salt);
    const [r] = await db.execute('UPDATE users SET password = ? WHERE id = ?', [hash, id]);
    if (r.affectedRows === 0) return res.status(404).json({ message: 'User tidak ditemukan.' });
    await logActivity(req.user?.id, 'Reset Password User', `Reset password user ID ${id}`);
    res.json({ message: 'Password berhasil direset.', password: newPass });
  } catch (e) {
    console.error('[admin] resetUserPassword:', e.message);
    res.status(500).json({ message: e.message });
  }
};

// @desc    Profil lengkap user (untuk admin): data dasar + statistik sesuai role
// @route   GET /api/admin/users/:id/profile
const getUserProfileAdmin = async (req, res) => {
  const userId = req.params.id;
  try {
    const [users] = await db.execute(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.avatar, u.is_active, u.is_verified,
              u.created_at, u.city_id, c.name AS city_name
       FROM users u LEFT JOIN cities c ON c.id = u.city_id
       WHERE u.id = ?`,
      [userId]
    );
    if (users.length === 0) return res.status(404).json({ message: 'User tidak ditemukan' });
    const user = users[0];
    const profile = { user, stats: {}, recent: [] };

    if (user.role === 'customer') {
      const [[agg]] = await db.execute(
        `SELECT COUNT(*) AS total_booking,
                COALESCE(SUM(status = 'completed'), 0) AS booking_selesai,
                COALESCE(SUM(status = 'cancelled'), 0) AS booking_batal,
                COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN inspection_price ELSE 0 END), 0) AS total_transaksi
         FROM bookings WHERE customer_id = ?`,
        [userId]
      );
      profile.stats = agg;
      const [recent] = await db.execute(
        `SELECT b.booking_number, b.status, b.payment_status, b.scheduled_date, b.vehicle_type,
                cb.name AS brand_name, cm.name AS model_name
         FROM bookings b
         LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
         LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
         WHERE b.customer_id = ?
         ORDER BY b.created_at DESC LIMIT 3`,
        [userId]
      );
      profile.recent = recent;
    } else if (user.role === 'inspector') {
      const [[agg]] = await db.execute(
        `SELECT COALESCE(SUM(status = 'completed'), 0) AS inspeksi_selesai,
                COALESCE(SUM(status IN ('confirmed', 'in_progress', 'pending_review')), 0) AS tugas_aktif
         FROM bookings WHERE inspector_id = ?`,
        [userId]
      );
      const [[rat]] = await db.execute(
        'SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS total_review FROM inspector_reviews WHERE inspector_id = ?',
        [userId]
      );
      profile.stats = { ...agg, avg_rating: rat.avg_rating, total_review: rat.total_review };
      const [recent] = await db.execute(
        `SELECT r.rating, r.comment, r.created_at, u.name AS customer_name
         FROM inspector_reviews r JOIN users u ON r.customer_id = u.id
         WHERE r.inspector_id = ?
         ORDER BY r.created_at DESC LIMIT 3`,
        [userId]
      );
      profile.recent = recent;
    }

    res.json(profile);
  } catch (e) {
    console.error('[admin] getUserProfileAdmin:', e.message);
    res.status(500).json({ message: 'Server error saat memuat profil user.' });
  }
};

exports.assignInspector = assignInspector;
exports.getInspectorSchedule = getInspectorSchedule;
exports.resetUserPassword = resetUserPassword;
exports.getActivityLogs = getActivityLogs;
exports.getAllUsers = getAllUsers;
exports.toggleUserStatus = toggleUserStatus;
exports.createUser = createUser;
exports.updateUser = updateUser;
exports.deleteUser = deleteUser;
exports.getStats = getStats;
exports.updateBookingAdmin = updateBookingAdmin;
exports.getContactMessages = getContactMessages;
exports.deleteContactMessage = deleteContactMessage;
exports.getUserProfileAdmin = getUserProfileAdmin;
