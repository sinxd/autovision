const db = require('../config/db');
const midtransClient = require('midtrans-client');
const { sandboxUntuk } = require('../utils/sandbox');
const { sqlBatasBayar, waktuMidtrans } = require('../utils/batasBayar');
const { sendEmail, emailTemplate, jadwalEmail, rupiahEmail, linkWeb } = require('../utils/sendEmail');
const { formatTanggalJam } = require('../utils/tanggal');

// Initialize Snap client
const getSnapInstance = () => {
  const snap = new midtransClient.Snap({
    isProduction: false,
    serverKey: process.env.MIDTRANS_SERVER_KEY,
    clientKey: process.env.MIDTRANS_CLIENT_KEY
  });
  // URL notifikasi dikirim di setiap transaksi (header X-Override-Notification), sehingga tidak
  // bergantung pada pengaturan di dashboard Midtrans. Diisi lewat MIDTRANS_NOTIFICATION_URL di .env.
  if (process.env.MIDTRANS_NOTIFICATION_URL) {
    snap.httpClient.http_client.defaults.headers.common['X-Override-Notification'] = process.env.MIDTRANS_NOTIFICATION_URL;
  }
  return snap;
};

// Notifikasi "pembayaran berhasil" ke customer & admin (sekali per booking).
// Catatan: status pesanan TIDAK otomatis "confirmed" saat bayar; konfirmasi
// terjadi ketika inspektor MENERIMA tugas.
// Nama metode pembayaran (kolom bookings.payment_type), sama dengan label di website.
const METODE_BAYAR = {
  qris: 'QRIS', gopay: 'GoPay', shopeepay: 'ShopeePay', bank_transfer: 'Transfer Bank (Virtual Account)',
  echannel: 'Mandiri Bill Payment', permata: 'Permata Virtual Account', credit_card: 'Kartu Kredit',
  cstore: 'Gerai Retail', akulaku: 'Akulaku', sandbox: 'Simulasi (Sandbox)',
};

// Email bukti pembayaran ke customer. Dikirim sekali, bersamaan dengan notifikasi lunas.
async function kirimEmailBuktiBayar(bookingId, sandbox) {
  const [rows] = await db.execute(
    `SELECT b.id, b.booking_number, b.status, b.inspection_price, b.payment_type, b.midtrans_order_id,
            b.scheduled_date, b.scheduled_time, b.plate_number, u.name, u.email, vc.name AS paket
     FROM bookings b
     JOIN users u ON b.customer_id = u.id
     LEFT JOIN vehicle_categories vc ON b.category_id = vc.id
     WHERE b.id = ?`,
    [bookingId]
  );
  const bk = rows[0];
  if (!bk || !bk.email) return;
  const dibatalkan = bk.status === 'cancelled';
  const tipe = String(bk.payment_type || '').toLowerCase();
  await sendEmail({
    to: bk.email,
    subject: `Pembayaran Berhasil — ${bk.booking_number} — AutoVision`,
    html: emailTemplate({
      title: 'Pembayaran Berhasil',
      name: bk.name,
      lines: ['Terima kasih, pembayaran Anda sudah kami terima. Berikut rinciannya:'],
      info: [
        ['Nomor booking', bk.booking_number],
        ['Paket inspeksi', bk.paket || '-'],
        ['Plat nomor', bk.plate_number ? String(bk.plate_number).toUpperCase() : '-'],
        ['Jadwal inspeksi', jadwalEmail(bk.scheduled_date, bk.scheduled_time)],
        ['Total dibayar', rupiahEmail(bk.inspection_price)],
        ['Metode pembayaran', tipe ? (METODE_BAYAR[tipe] || tipe) : '-'],
        ['Nomor order', bk.midtrans_order_id || '-'],
        ['Dikonfirmasi', formatTanggalJam(new Date())],
      ],
      button: { label: 'Lihat Booking', url: linkWeb(`/customer/booking/${bk.id}`) },
      afterLines: [dibatalkan
        ? 'Booking ini sudah dibatalkan sebelum pembayaran diterima. Admin akan memproses pengembalian dana Anda; kami akan mengabari lewat email dan notifikasi aplikasi.'
        : 'Langkah berikutnya: admin akan menugaskan inspektor untuk jadwal di atas. Anda akan mendapat pemberitahuan lewat email dan notifikasi aplikasi begitu inspektor ditugaskan.'],
      footerNote: 'Simpan email ini sebagai bukti pembayaran.' + (sandbox ? ' [SIMULASI SANDBOX: tidak ada uang yang ditransfer.]' : ''),
    }),
  });
}

async function kirimNotifikasiLunas(bookingId, { sandbox = false } = {}) {
  const [bookings] = await db.execute(
    `SELECT b.id, b.customer_id, b.booking_number, b.status, u.name AS customer_name
     FROM bookings b JOIN users u ON b.customer_id = u.id
     WHERE b.id = ?`,
    [bookingId]
  );
  if (bookings.length === 0) return;
  const bk = bookings[0];
  // Hindari notifikasi ganda: hanya kirim bila belum ada notif 'payment' utk booking ini
  const [existing] = await db.execute(
    "SELECT id FROM notifications WHERE booking_id = ? AND type = 'payment' LIMIT 1",
    [bk.id]
  );
  if (existing.length > 0) return;
  const tanda = sandbox ? ' [SIMULASI SANDBOX]' : '';
  await db.execute(
    `INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)`,
    [bk.customer_id, 'Pembayaran Berhasil!',
     `Pembayaran untuk booking ${bk.booking_number} telah diverifikasi. Admin akan menugaskan inspektor untuk Anda.${tanda}`,
     'success', bk.id]
  );
  // Email bukti bayar ke customer & email ke admin tidak ditunggu, supaya balasan ke webhook Midtrans tetap cepat.
  kirimEmailLunas(bk.id, sandbox).catch((e) => console.error('[payment] email lunas:', e.message));
  const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
  for (const admin of admins) {
    await db.execute(
      `INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)`,
      [admin.id, 'Pembayaran Diterima 💰',
       (bk.status === 'cancelled'
         ? `Booking ${bk.booking_number} atas nama ${bk.customer_name} DIBAYAR setelah dibatalkan. Periksa dan proses pengembalian dana.`
         : `Booking ${bk.booking_number} atas nama ${bk.customer_name} telah dibayar. Silakan tugaskan inspektor.`) + tanda,
       'payment', bk.id]
    );
  }
}

// Memetakan status transaksi Midtrans -> status lokal, lalu memperbarui DB
// (payment_status + auto-confirm booking + notifikasi). Dipakai oleh webhook
// MAUPUN pengecekan status manual dari frontend (agar otomatis di localhost).
const applyPaymentStatus = async (orderId, transactionStatus, fraudStatus, meta = {}) => {
  let localPaymentStatus = null;
  if (transactionStatus === 'capture') {
    localPaymentStatus = (fraudStatus === 'challenge') ? 'pending' : 'paid';
  } else if (transactionStatus === 'settlement') {
    localPaymentStatus = 'paid';
  } else if (transactionStatus === 'cancel' || transactionStatus === 'deny') {
    localPaymentStatus = 'failed';
  } else if (transactionStatus === 'pending') {
    localPaymentStatus = 'pending';
  } else if (transactionStatus === 'expire') {
    localPaymentStatus = 'expired';
  }

  // order_id Midtrans = "<booking_number>-<stempel waktu base36>". Nomor booking
  // diturunkan dari order_id agar pembayaran dari percobaan LAMA (mis. VA yang
  // dibuat sebelum customer membuka popup lagi) tetap tercatat ke booking-nya.
  const bookingNumber = /^BK-(?:\d+|(?:MBL|MTR)-\d{2}-\d+)-[0-9a-z]+$/i.test(String(orderId))
    ? String(orderId).replace(/-[0-9a-z]+$/i, '')
    : String(orderId);
  const [curRows] = await db.execute(
    'SELECT id, payment_status, midtrans_order_id FROM bookings WHERE midtrans_order_id = ? OR booking_number = ? LIMIT 1',
    [orderId, bookingNumber]
  );
  if (curRows.length === 0) return localPaymentStatus || 'unpaid';
  const cur = curRows[0];

  // Simpan metode bayar & transaction_id dari Midtrans. Dipakai alur refund:
  // hanya kartu/e-wallet/QRIS yang bisa dikembalikan lewat API, sedangkan VA
  // dan transfer bank WAJIB ditransfer manual oleh admin.
  if ((meta.paymentType || meta.transactionId) && (localPaymentStatus === 'paid' || cur.payment_status !== 'paid')) {
    try {
      await db.execute(
        `UPDATE bookings SET payment_type = COALESCE(?, payment_type),
                             midtrans_transaction_id = COALESCE(?, midtrans_transaction_id)
         WHERE id = ?`,
        [meta.paymentType || null, meta.transactionId || null, cur.id]
      );
    } catch (e) { console.error('[payment] simpan metadata Midtrans:', e.message); }
  }

  // Status yang tidak dikenali (mis. 'refund', 'authorize') tidak mengubah apa pun.
  if (!localPaymentStatus) return cur.payment_status;
  // Sudah lunas / sedang refund: jangan pernah diturunkan oleh notifikasi yang
  // datang terlambat atau oleh tombol "Cek Status" setelah pembatalan.
  if (cur.payment_status === 'refund_pending') return cur.payment_status;
  if (cur.payment_status === 'paid' && localPaymentStatus !== 'paid') return cur.payment_status;
  // Status gagal/kedaluwarsa dari percobaan LAMA tidak boleh menimpa percobaan
  // yang sedang berjalan. Hanya 'paid' yang diterima dari order mana pun.
  if (localPaymentStatus !== 'paid' && cur.midtrans_order_id && cur.midtrans_order_id !== orderId) {
    return cur.payment_status;
  }

  await db.execute("UPDATE bookings SET assign_wait_since = IF(? = 'paid' AND payment_status <> 'paid', NOW(), assign_wait_since), paid_at = IF(? = 'paid' AND payment_status <> 'paid', NOW(), paid_at), payment_status = ? WHERE id = ?", [localPaymentStatus, localPaymentStatus, localPaymentStatus, cur.id]);

  if (localPaymentStatus === 'paid') await kirimNotifikasiLunas(cur.id);
  return localPaymentStatus;
};

// @desc    Get Midtrans Snap token for payment
// @route   POST /api/bookings/:id/payment
// @access  Private (Customer)
const getPaymentSnapToken = async (req, res) => {
  const bookingId = req.params.id;
  const customerId = req.user.id;

  try {
    // 1. Fetch booking with customer details and inspection price
    const [bookings] = await db.execute(
      `SELECT b.*, u.name as customer_name, u.email as customer_email, u.phone as customer_phone,
              COALESCE(b.inspection_price, vcat.price, cb.inspection_price) AS inspection_price,
              TIMESTAMPDIFF(SECOND, NOW(), ${sqlBatasBayar('b')}) AS sisa_detik_bayar
       FROM bookings b
       JOIN users u ON b.customer_id = u.id
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       WHERE b.id = ?`,
      [bookingId]
    );

    if (bookings.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    const booking = bookings[0];

    // Mode test pembayaran: bila PAYMENT_TEST_MODE=true di .env, semua transaksi
    // dibuat dengan nominal kecil (default Rp 1) untuk uji coba Midtrans Sandbox.
    const testMode = process.env.PAYMENT_TEST_MODE === 'true';
    const testAmount = Number(process.env.TEST_PAYMENT_AMOUNT) || 1;

    // Verify customer authorization (hanya pemilik booking yang membayar)
    if (req.user.role !== 'customer' || Number(booking.customer_id) !== Number(customerId)) {
      return res.status(403).json({ message: 'Not authorized to pay for this booking' });
    }

    // If already paid, block regeneration
    if (['paid', 'refund_pending'].includes(booking.payment_status)) {
      return res.status(400).json({ message: 'Booking has already been paid.' });
    }
    if (booking.status === 'cancelled') {
      return res.status(400).json({ message: 'Booking ini sudah dibatalkan sehingga tidak dapat dibayar.' });
    }
    if (!(Number(booking.inspection_price) > 0)) {
      return res.status(400).json({ message: 'Harga paket booking ini belum tersedia. Hubungi admin.' });
    }
    // Batas waktu pembayaran (utils/batasBayar.js): lewat batas tidak bisa dibayar lagi,
    // dan booking dibatalkan otomatis oleh paymentExpiryScheduler.
    if (!(Number(booking.sisa_detik_bayar) > 0)) {
      return res.status(400).json({
        message: 'Batas waktu pembayaran booking ini sudah lewat, sehingga booking dibatalkan otomatis. Silakan buat booking baru.'
      });
    }

    // 2. Return existing snap token if it is already generated and valid
    //    (di mode test, selalu buat ulang agar nominalnya pasti Rp 1).
    //    Token Snap berlaku 24 jam; umur token dibaca dari stempel waktu di
    //    order_id. Token yang hampir kedaluwarsa dibuat ulang agar customer
    //    tidak terjebak di popup yang gagal terus.
    const stempel = parseInt(String(booking.midtrans_order_id || '').split('-').pop(), 36);
    const umurJam = Number.isFinite(stempel) ? (Date.now() - stempel) / 3600000 : 0;
    if (!testMode && booking.snap_token && booking.payment_status === 'pending' && umurJam < 23) {
      return res.json({ snapToken: booking.snap_token });
    }

    // 3. Initialize Midtrans snap transaction
    const snap = getSnapInstance();
    let grossAmount = Math.round(Number(booking.inspection_price));
    if (testMode) grossAmount = testAmount;
    // order_id UNIK per percobaan agar tidak kena "order_id sudah digunakan"
    // saat membuka halaman bayar berulang. Disimpan untuk pencocokan status.
    const orderId = `${booking.booking_number}-${Date.now().toString(36)}`;
    const parameter = {
      transaction_details: {
        order_id: orderId,
        gross_amount: grossAmount
      },
      item_details: [
        {
          id: 'INSPEKSI',
          name: testMode ? 'AutoVision - Inspeksi (TEST)' : 'AutoVision - Inspeksi Kendaraan',
          price: grossAmount,
          quantity: 1
        }
      ],
      customer_details: {
        first_name: booking.customer_name,
        email: booking.customer_email,
        phone: booking.customer_phone || ""
      },
      // VA/QRIS ikut kedaluwarsa tepat pada batas bayar booking.
      expiry: {
        start_time: waktuMidtrans(),
        unit: 'minutes',
        duration: Math.max(1, Math.floor(Number(booking.sisa_detik_bayar) / 60))
      }
    };

    const transaction = await snap.createTransaction(parameter);
    const snapToken = transaction.token;

    // Update token and status in database
    await db.execute(
      'UPDATE bookings SET snap_token = ?, midtrans_order_id = ?, payment_status = "pending" WHERE id = ?',
      [snapToken, orderId, bookingId]
    );

    res.json({ snapToken });
  } catch (error) {
    console.error('Midtrans Snap Error:', error);
    res.status(500).json({ message: 'Failed to create payment transaction: ' + error.message });
  }
};

// @desc    Webhook notification from Midtrans
// @route   POST /api/bookings/payment-callback
// @access  Public
const paymentCallback = async (req, res) => {
  const snap = getSnapInstance();

  try {
    const statusResponse = await snap.transaction.notification(req.body);
    const orderId = statusResponse.order_id; // booking_number
    console.log(`Received Midtrans callback for Order: ${orderId}, Status: ${statusResponse.transaction_status}`);
    await applyPaymentStatus(orderId, statusResponse.transaction_status, statusResponse.fraud_status, {
      paymentType: statusResponse.payment_type,
      transactionId: statusResponse.transaction_id,
    });
    res.status(200).send('OK');
  } catch (error) {
    // Notifikasi untuk transaksi yang tidak ada di Midtrans (mis. notifikasi uji dari dashboard
    // dengan order fiktif) dibalas 200 agar tidak dikirim ulang; tidak ada data yang diubah.
    if (String(error?.httpStatusCode) === '404') {
      console.warn(`Midtrans callback diabaikan: transaksi ${req.body?.order_id || '-'} tidak ditemukan.`);
      return res.status(200).send('OK');
    }
    console.error('Midtrans Callback Error:', error);
    res.status(500).json({ message: 'Webhook error: ' + error.message });
  }
};

// @desc    Cek status pembayaran LANGSUNG ke Midtrans lalu sinkronkan DB.
//          Dipakai frontend setelah popup Snap selesai, agar verifikasi
//          OTOMATIS walau webhook tidak tersedia (mis. di localhost).
// @route   POST /api/payments/:id/status
// @access  Private (Customer)
const checkPaymentStatus = async (req, res) => {
  const snap = getSnapInstance();
  const bookingId = req.params.id;
  try {
    const [rows] = await db.execute(
      'SELECT booking_number, midtrans_order_id, customer_id FROM bookings WHERE id = ?',
      [bookingId]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Booking not found' });
    if (req.user.role !== 'admin' && Number(rows[0].customer_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    const orderId = rows[0].midtrans_order_id || rows[0].booking_number;

    let statusResponse;
    try {
      statusResponse = await snap.transaction.status(orderId);
    } catch (e) {
      // Transaksi belum ada di Midtrans (belum bayar) -> kembalikan status saat ini
      const [cur] = await db.execute('SELECT payment_status, status FROM bookings WHERE id = ?', [bookingId]);
      return res.json({ payment_status: cur[0]?.payment_status || 'unpaid', status: cur[0]?.status, synced: false });
    }

    const payment_status = await applyPaymentStatus(
      orderId, statusResponse.transaction_status, statusResponse.fraud_status,
      { paymentType: statusResponse.payment_type, transactionId: statusResponse.transaction_id }
    );
    const [cur] = await db.execute('SELECT status FROM bookings WHERE id = ?', [bookingId]);
    res.json({ payment_status, status: cur[0]?.status, synced: true });
  } catch (error) {
    console.error('checkPaymentStatus error:', error);
    res.status(500).json({ message: 'Gagal cek status pembayaran: ' + error.message });
  }
};


// @desc    MODE SANDBOX: tandai booking lunas tanpa Midtrans (uji coba/screenshot)
// @route   POST /api/payments/:id/simulate
// @access  Private (Customer pemilik booking) — hanya saat mode sandbox menyala
const simulatePayment = async (req, res) => {
  try {
    if (!(await sandboxUntuk(req.user.id))) {
      return res.status(403).json({ message: 'Simulasi pembayaran hanya tersedia untuk akun penguji saat mode sandbox menyala.' });
    }
    const [rows] = await db.execute(
      `SELECT b.id, b.customer_id, b.status, b.payment_status,
              COALESCE(b.inspection_price, vcat.price, cb.inspection_price) AS inspection_price
       FROM bookings b
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       WHERE b.id = ?`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Booking not found' });
    const bk = rows[0];
    if (req.user.role !== 'customer' || Number(bk.customer_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Not authorized to pay for this booking' });
    }
    if (['paid', 'refund_pending'].includes(bk.payment_status)) {
      return res.status(400).json({ message: 'Booking has already been paid.' });
    }
    if (bk.status === 'cancelled') {
      return res.status(400).json({ message: 'Booking ini sudah dibatalkan sehingga tidak dapat dibayar.' });
    }
    await db.execute(
      `UPDATE bookings SET payment_status = 'paid', payment_type = 'sandbox',
              snap_token = NULL, midtrans_order_id = NULL, assign_wait_since = NOW(), paid_at = NOW()
       WHERE id = ?`,
      [bk.id]
    );
    await kirimNotifikasiLunas(bk.id, { sandbox: true });
    res.json({ message: 'Pembayaran disimulasikan (mode sandbox). Booking kini berstatus lunas.', payment_status: 'paid' });
  } catch (error) {
    console.error('simulatePayment error:', error);
    res.status(500).json({ message: 'Gagal mensimulasikan pembayaran.' });
  }
};

// Email setelah pembayaran lunas: bukti bayar ke customer dan pemberitahuan ke admin
// (dipanggil dari kirimNotifikasiLunas di atas). Diletakkan di bawah agar nomor
// baris kode yang dikutip di buku tidak bergeser.
const emailAdmin = require('../utils/emailAdmin');
async function kirimEmailLunas(bookingId, sandbox) {
  await kirimEmailBuktiBayar(bookingId, sandbox);
  await emailAdmin.bookingLunas(bookingId, { sandbox });
}

module.exports = { getPaymentSnapToken, paymentCallback, checkPaymentStatus, simulatePayment, applyPaymentStatus };
