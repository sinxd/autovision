const db = require('../config/db');
const { sendEmail, emailTemplate, jadwalEmail, rupiahEmail, linkWeb } = require('../utils/sendEmail');
const { hitungKebijakanRefund, buatRefundUntukPembatalan } = require('./refundController');
const { sandboxUntuk } = require('../utils/sandbox');
const { simpanDenganNomorBaru } = require('../utils/nomorUrut');
const { formatTanggal } = require('../utils/tanggal');
const { cekTelepon } = require('../utils/telepon');
const { BATAS_BAYAR_MENIT, sqlBatasBayar, jamBatasBayarBaru } = require('../utils/batasBayar');

// @desc    Create new booking
// @route   POST /api/bookings
// @access  Private (Customer)
const createBooking = async (req, res) => {
  const {
    city_id, address, category_id,
    plate_number, scheduled_date,
    scheduled_time, notes, vehicle_type, latitude, longitude, contact_phone, asking_price
  } = req.body;

  try {
    const customer_id = req.user.id;
    if (req.user.role !== 'customer') {
      return res.status(403).json({ message: 'Hanya akun customer yang dapat membuat booking.' });
    }

    // Sesuai proposal: customer memilih PAKET/KATEGORI (mis. Sedan) + jadwal + lokasi.
    // Merek/model/varian spesifik diisi INSPEKTOR saat inspeksi, jadi bersifat opsional.
    const required = { city_id, category_id, scheduled_date, scheduled_time };
    for (const [key, val] of Object.entries(required)) {
      if (val === undefined || val === null || val === "") {
        return res.status(400).json({ message: `Field wajib belum lengkap: ${key}` });
      }
    }
    const telepon = cekTelepon(contact_phone, true);
    if (telepon.pesan) return res.status(400).json({ message: telepon.pesan });

    // Validasi jadwal DI SISI SERVER. Pembatasan di form (input min=...) mudah
    // dilewati lewat permintaan API langsung, sehingga aturan yang sama harus
    // ditegakkan di sini: tanggal valid, paling cepat BESOK, maksimal 90 hari
    // ke depan, dan jam berada pada rentang operasional.
    const MAX_HARI_KE_DEPAN = 90;
    const hariIni = new Date(); hariIni.setHours(0, 0, 0, 0);
    const tglPilih = new Date(`${scheduled_date}T00:00:00`);
    if (isNaN(tglPilih.getTime())) {
      return res.status(400).json({ message: 'Format tanggal inspeksi tidak valid.' });
    }
    const selisihHari = Math.round((tglPilih - hariIni) / 86400000);
    // Mode sandbox (akun penguji saja): booking boleh untuk HARI INI (uji coba & screenshot).
    const minHari = (await sandboxUntuk(req.user?.id)) ? 0 : 1;
    if (selisihHari < minHari) {
      return res.status(400).json({
        message: minHari === 0 ? 'Tanggal inspeksi tidak boleh di masa lalu.' : 'Tanggal inspeksi paling cepat adalah besok.'
      });
    }
    if (selisihHari > MAX_HARI_KE_DEPAN) {
      return res.status(400).json({ message: `Tanggal inspeksi maksimal ${MAX_HARI_KE_DEPAN} hari ke depan.` });
    }
    const jam = parseInt(String(scheduled_time).slice(0, 2), 10);
    // Slot terakhir 16:00 (sama dengan pilihan jam di form & Syarat Ketentuan).
    if (isNaN(jam) || jam < 8 || jam > 16) {
      return res.status(400).json({ message: 'Jam inspeksi berada di luar jam operasional (08:00–16:00).' });
    }

    // Kota harus ada dan masih aktif dilayani.
    const [kotaAktif] = await db.execute('SELECT is_active FROM cities WHERE id = ?', [Number(city_id)]);
    if (kotaAktif.length === 0 || Number(kotaAktif[0].is_active) === 0) {
      return res.status(400).json({ message: 'Kota yang dipilih tidak tersedia untuk layanan inspeksi.' });
    }

    // ── Validasi titik lokasi harus berada di kota yang dipilih ───────────
    // Tanpa ini, customer dapat memilih kota Bandung namun menandai titik di
    // Surabaya, sehingga inspektor dikirim ke wilayah yang salah.
    if (latitude != null && longitude != null) {
      try {
        const [kota] = await db.execute(
          'SELECT name, latitude, longitude, radius_km FROM cities WHERE id = ?',
          [city_id]
        );
        const k = kota[0];
        if (k && k.latitude != null && k.longitude != null) {
          const R = 6371; // radius bumi (km)
          const rad = (d) => (d * Math.PI) / 180;
          const dLat = rad(Number(latitude) - Number(k.latitude));
          const dLon = rad(Number(longitude) - Number(k.longitude));
          const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(rad(Number(k.latitude))) * Math.cos(rad(Number(latitude))) *
            Math.sin(dLon / 2) ** 2;
          const jarakKm = 2 * R * Math.asin(Math.sqrt(a));
          const batas = Number(k.radius_km) || 60;
          if (jarakKm > batas) {
            return res.status(400).json({
              message: `Titik lokasi berjarak sekitar ${Math.round(jarakKm)} km dari ${k.name}. ` +
                       `Pastikan titik pada peta berada di ${k.name}, atau ubah pilihan kota Anda.`
            });
          }
        }
      } catch (e) {
        // Bila pemeriksaan gagal (mis. kolom belum ada), jangan menghalangi booking.
        console.error('[booking] validasi lokasi kota:', e.message);
      }
    }

    // Cegah jadwal bentrok: customer yang sama tidak boleh punya 2 booking aktif
    // di tanggal & jam yang sama
    const normalizedTime = (scheduled_time && scheduled_time.length === 5) ? `${scheduled_time}:00` : scheduled_time;
    const [clash] = await db.execute(
      `SELECT id FROM bookings 
       WHERE customer_id = ? AND scheduled_date = ? AND scheduled_time = ?
       AND status NOT IN ('cancelled', 'completed')`,
      [Number(customer_id), scheduled_date, normalizedTime]
    );
    if (clash.length > 0) {
      return res.status(409).json({
        message: 'Anda sudah memiliki booking pada tanggal dan jam yang sama. Silakan pilih waktu lain.'
      });
    }

    // Harga yang ditawarkan penjual (opsional) untuk penilaian kesesuaian harga.
    const hargaPenawaran = bacaHargaPenawaran(asking_price);
    if (hargaPenawaran === false) {
      return res.status(400).json({ message: 'Harga penawaran penjual tidak valid.' });
    }

    // Harga inspeksi = harga PAKET/KATEGORI yang dipilih (snapshot ke booking).
    let resolvedPrice = 0;
    let resolvedVehicleType = vehicle_type || 'mobil';
    try {
      const [catRows] = await db.execute(
        'SELECT price, vehicle_type FROM vehicle_categories WHERE id = ?',
        [Number(category_id)]
      );
      if (catRows.length) {
        resolvedPrice = Math.round(Number(catRows[0].price)) || 0;
        resolvedVehicleType = catRows[0].vehicle_type || resolvedVehicleType;
      }
    } catch (e) {
      console.error('[createBooking] resolve price:', e.message);
    }
    // Tanpa harga paket, pembayaran Midtrans pasti gagal (gross_amount 0).
    if (resolvedPrice <= 0) {
      return res.status(400).json({ message: 'Paket inspeksi tidak ditemukan atau belum memiliki harga.' });
    }

    const numOrNull = (v) => (v !== undefined && v !== null && v !== '') ? Number(v) : null;
    const params = [
      null, // booking_number, diisi saat disimpan
      Number(customer_id),
      Number(city_id),
      address ?? null,
      Number(category_id),
      plate_number ? String(plate_number) : null,
      scheduled_date,
      normalizedTime,
      notes ?? null,
      'pending',
      resolvedVehicleType,
      resolvedPrice,
      numOrNull(latitude),
      numOrNull(longitude),
      telepon.nomor,
      hargaPenawaran
    ];

    // Nomor booking bermakna, mis. BK-MBL-26-0001 (jenis kendaraan, tahun, urutan pada tahun itu).
    let booking_number;
    const result = await simpanDenganNomorBaru('BK', 'bookings', 'booking_number', resolvedVehicleType, async (nomor) => {
      params[0] = nomor;
      const [hasil] = await db.execute(
        `INSERT INTO bookings (
          booking_number, customer_id, city_id, address, category_id,
          plate_number, scheduled_date, scheduled_time, notes, status, vehicle_type, inspection_price,
          latitude, longitude, contact_phone, asking_price
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params
      );
      booking_number = nomor;
      return hasil;
    });

    // Create notification for customer
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)',
      [
        Number(customer_id),
        'Booking Berhasil!',
        `Pemesanan ${booking_number} berhasil dibuat. Selesaikan pembayaran sebelum pukul ${jamBatasBayarBaru()} WIB (${BATAS_BAYAR_MENIT / 60} jam), atau booking dibatalkan otomatis.`,
        'success'
      ]
    );

    // Kirim email konfirmasi (fail-safe: tidak menggagalkan booking bila email error)
    try {
      const [users] = await db.execute('SELECT name, email FROM users WHERE id = ?', [Number(customer_id)]);
      if (users.length > 0 && users[0].email) {
        const [[kota]] = await db.execute('SELECT name FROM cities WHERE id = ?', [Number(city_id)]);
        const [[paket]] = await db.execute('SELECT name FROM vehicle_categories WHERE id = ?', [Number(category_id)]);
        await sendEmail({
          to: users[0].email,
          subject: `Konfirmasi Booking ${booking_number} — AutoVision`,
          html: emailTemplate({
            title: 'Konfirmasi Booking Inspeksi',
            name: users[0].name,
            lines: [
              'Terima kasih sudah memilih AutoVision. Booking inspeksi Anda sudah kami terima dengan rincian berikut:',
            ],
            info: [
              ['Nomor booking', booking_number],
              ['Paket inspeksi', paket?.name || '-'],
              ['Plat nomor', plate_number ? String(plate_number).toUpperCase() : '-'],
              ['Jadwal inspeksi', jadwalEmail(scheduled_date, scheduled_time)],
              ['Lokasi', [kota?.name, address].filter(Boolean).join(' — ') || '-'],
              ['Total biaya', rupiahEmail(resolvedPrice)],
              ['Bayar sebelum', `pukul ${jamBatasBayarBaru()} WIB (${BATAS_BAYAR_MENIT / 60} jam setelah booking dibuat)`],
            ],
            button: { label: 'Bayar Sekarang', url: linkWeb(`/customer/booking/${result.insertId}`) },
            afterLines: [
              'Jika belum dibayar sampai batas waktu tersebut, booking dibatalkan otomatis tanpa biaya.',
              'Setelah pembayaran lunas, admin akan menugaskan inspektor. Anda akan menerima pemberitahuan berikutnya melalui email dan notifikasi aplikasi.',
            ],
            footerNote: 'Jika Anda tidak merasa melakukan pemesanan ini, abaikan email ini atau hubungi kami.',
          }),
        });
      }
    } catch (e) {
      console.error('[email] createBooking:', e.message);
    }

    res.status(201).json({
      id: result.insertId,
      booking_number,
      message: 'Booking created successfully'
    });
  } catch (error) {
    console.error('Create booking error:', error);
    // Kirim detail error agar mudah didiagnosa (sqlMessage dari MySQL)
    res.status(500).json({
      message: 'Server error',
      detail: error.sqlMessage || error.message,
      code: error.code
    });
  }
};

// Email pemberitahuan alur booking (tidak ditunggu; kegagalan hanya dicatat di log).
const emailKabar = require('../utils/emailKabar');
const tanpaTunggu = (p) => p.catch((e) => console.error('[email kabar]', e.message));

// @desc    Get all bookings (Admin: all, Customer: own, Inspector: assigned)
// @route   GET /api/bookings
// @access  Private
const getBookings = async (req, res) => {
  try {
    let query = `
      SELECT b.*,
             -- Plat nomor: hasil pencatatan inspektor (sesuai STNK) bila sudah diisi,
             -- selain itu plat yang diisi pelanggan saat pemesanan (boleh kosong).
             COALESCE(NULLIF(TRIM(ins.plate_number), ''), b.plate_number) AS plate_number,
             u.name as customer_name, u.phone as customer_phone, c.name as city_name, 
             cb.name as brand_name, COALESCE(b.inspection_price, vcat.price, cb.inspection_price) AS inspection_price, cm.name as model_name, 
             vcat.name as category_name,
             i.name as inspector_name,
             -- Status & identitas kendaraan dari laporan inspeksi (dipakai halaman Bandingkan
             -- untuk hanya menampilkan booking yang laporannya benar-benar tersedia).
             ins.status AS inspection_status, ins.brand AS report_brand, ins.model AS report_model,
             ins.variant AS report_variant, ins.year AS report_year, ins.exterior_color AS report_color,
             -- Batas 24 jam pengisian laporan (utils/batasInspeksi.js): sisa detik
             -- (negatif = terlambat) dan penanda laporan dikirim melewati batas.
             TIMESTAMPDIFF(SECOND, NOW(), ins.deadline_at) AS sisa_detik_laporan, ins.submitted_late AS laporan_terlambat,
             ${sqlBatasBayar('b')} AS payment_deadline
      FROM bookings b
      JOIN users u ON b.customer_id = u.id
      JOIN cities c ON b.city_id = c.id
      LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
      LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
      LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
      LEFT JOIN users i ON b.inspector_id = i.id
      LEFT JOIN inspections ins ON ins.booking_id = b.id
    `;
    let params = [];

    if (req.user.role === 'customer') {
      query += ' WHERE b.customer_id = ?';
      params.push(req.user.id);
    } else if (req.user.role === 'inspector') {
      query += ' WHERE b.inspector_id = ?';
      params.push(req.user.id);
    }

    query += ' ORDER BY b.scheduled_date DESC, b.scheduled_time DESC';

    const [bookings] = await db.execute(query, params);
    res.json(bookings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get booking by ID
// @route   GET /api/bookings/:id
// @access  Private
const getBookingById = async (req, res) => {
  try {
    const [bookings] = await db.execute(
      `SELECT b.*,
              -- Plat & identitas kendaraan hasil pencatatan inspektor (lihat getBookings)
              COALESCE(NULLIF(TRIM(ins.plate_number), ''), b.plate_number) AS plate_number,
              ins.brand AS report_brand, ins.model AS report_model, ins.variant AS report_variant,
              u.name as customer_name, u.phone as customer_phone, u.email as customer_email,
              c.name as city_name, cb.name as brand_name, COALESCE(b.inspection_price, vcat.price, cb.inspection_price) AS inspection_price,
              cm.name as model_name, cv.name as variant_name, vcat.name as category_name,
              i.name as inspector_name,
              -- Tahun & warna kendaraan diisi inspektor (sesuai STNK) di laporan inspeksi
              (SELECT x.year FROM inspections x WHERE x.booking_id = b.id) AS report_year,
              (SELECT x.exterior_color FROM inspections x WHERE x.booking_id = b.id) AS report_color,
              (SELECT TIMESTAMPDIFF(SECOND, NOW(), x.deadline_at) FROM inspections x WHERE x.booking_id = b.id) AS sisa_detik_laporan,
              (SELECT x.submitted_late FROM inspections x WHERE x.booking_id = b.id) AS laporan_terlambat,
              ${sqlBatasBayar('b')} AS payment_deadline
       FROM bookings b
       JOIN users u ON b.customer_id = u.id
       JOIN cities c ON b.city_id = c.id
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_variants cv ON cv.id = (SELECT x.car_variant_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN users i ON b.inspector_id = i.id
       LEFT JOIN inspections ins ON ins.booking_id = b.id
       WHERE b.id = ?`,
      [req.params.id]
    );

    if (bookings.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    const booking = bookings[0];
    // Email customer hanya untuk admin (halaman detail booking admin).
    if (req.user.role !== 'admin') delete booking.customer_email;

    // Check authorization
    if (req.user.role === 'customer' && booking.customer_id !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (req.user.role === 'inspector' && booking.inspector_id !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    // Ulasan customer utk booking ini (bila ada) + rata-rata rating inspektor
    try {
      const [[rev]] = await db.execute('SELECT rating, comment FROM inspector_reviews WHERE booking_id = ?', [req.params.id]);
      booking.my_review = rev || null;
      if (booking.inspector_id) {
        const [[agg]] = await db.execute(
          'SELECT ROUND(AVG(rating),1) AS avg_rating, COUNT(*) AS review_count FROM inspector_reviews WHERE inspector_id = ?',
          [booking.inspector_id]
        );
        booking.inspector_avg_rating = agg.avg_rating;
        booking.inspector_review_count = agg.review_count;
      }
    } catch (e) { /* tabel review opsional */ }

    // Status pengembalian dana (bila booking lunas lalu dibatalkan).
    try {
      const [rf] = await db.execute(
        `SELECT status, refund_amount, refund_percent, policy_note, admin_note,
                bank_name, bank_account_number, bank_account_name, proof_image,
                created_at, processed_at
         FROM refunds WHERE booking_id = ?`,
        [req.params.id]
      );
      booking.refund = rf[0] || null;
    } catch (e) { booking.refund = null; /* tabel refunds belum ada */ }

    res.json(booking);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Cancel a booking
// @route   PUT /api/bookings/:id/cancel
// @access  Private (Customer - owner only)
const cancelBooking = async (req, res) => {
  const bookingId = req.params.id;
  const reason = (req.body.reason || '').toString().trim().slice(0, 255);

  try {
    // Harga diambil dengan fallback yang sama seperti tampilan booking, agar
    // nominal refund tidak 0 untuk booking lama yang kolom harganya kosong.
    const [bookings] = await db.execute(
      `SELECT b.*, COALESCE(b.inspection_price, vcat.price, cb.inspection_price, 0) AS inspection_price
       FROM bookings b
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       WHERE b.id = ?`,
      [bookingId]
    );

    if (bookings.length === 0) {
      return res.status(404).json({ message: 'Booking tidak ditemukan' });
    }

    const booking = bookings[0];

    // Hanya customer pemilik booking yang boleh membatalkan lewat endpoint ini.
    // (Admin membatalkan lewat PUT /api/admin/bookings/:id.)
    if (req.user.role !== 'customer' || Number(booking.customer_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Anda tidak berhak membatalkan booking ini' });
    }

    // Already cancelled
    if (booking.status === 'cancelled') {
      return res.status(400).json({ message: 'Booking ini sudah dibatalkan sebelumnya' });
    }

    // Cannot cancel once inspection is underway or finished
    if (['in_progress', 'pending_review', 'completed'].includes(booking.status)) {
      return res.status(400).json({
        message: 'Booking tidak dapat dibatalkan karena inspeksi sudah berjalan atau selesai'
      });
    }

    // Booking yang SUDAH DIBAYAR masuk alur refund (kebijakan 24 jam).
    const sudahBayar = booking.payment_status === 'paid';
    let kebijakan = null;
    const bank = {
      bank_name: (req.body.bank_name || '').toString().trim(),
      bank_account_number: (req.body.bank_account_number || '').toString().trim(),
      bank_account_name: (req.body.bank_account_name || '').toString().trim(),
    };
    if (sudahBayar) {
      kebijakan = hitungKebijakanRefund(booking);
      const rekeningLengkap = bank.bank_name && bank.bank_account_number && bank.bank_account_name;
      if (kebijakan.eligible && !rekeningLengkap) {
        return res.status(400).json({
          code: 'REFUND_ACCOUNT_REQUIRED',
          message: 'Lengkapi rekening tujuan pengembalian dana (nama bank, nomor rekening, dan nama pemilik).',
          refund_preview: { eligible: kebijakan.eligible, amount: kebijakan.amount, percent: kebijakan.percent, note: kebijakan.note }
        });
      }
    }

    // Perform cancellation. Status lama ikut di WHERE agar pembatalan tidak
    // bertabrakan dengan inspektor yang menekan "Mulai" pada saat bersamaan.
    const [upd] = await db.execute(
      `UPDATE bookings SET status = 'cancelled'${sudahBayar && kebijakan.eligible ? ", payment_status = 'refund_pending'" : ''}
       WHERE id = ? AND status = ?`,
      [bookingId, booking.status]
    );
    if (upd.affectedRows === 0) {
      return res.status(409).json({ message: 'Status booking baru saja berubah. Muat ulang halaman lalu coba lagi.' });
    }

    // Catatan refund + notifikasi admin + email rincian ke customer.
    let hasilRefund = null;
    if (sudahBayar) {
      try {
        hasilRefund = await buatRefundUntukPembatalan(booking, { reason, bank });
      } catch (e) {
        console.error('[booking] buat refund:', e.message);
      }
    }

    // Notify the customer
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
      [
        booking.customer_id,
        'Booking Dibatalkan',
        `Pemesanan ${booking.booking_number} telah dibatalkan${reason ? `. Alasan: ${reason}` : '.'}` +
          (hasilRefund ? (hasilRefund.eligible
            ? ` Dana Rp ${Number(hasilRefund.amount).toLocaleString('id-ID')} akan dikembalikan dalam 1–3 hari kerja.`
            : ' Sesuai S&K, dana tidak dikembalikan karena pembatalan kurang dari 24 jam sebelum jadwal.') : ''),
        'warning',
        bookingId
      ]
    );

    // Notify assigned inspector (if any)
    if (booking.inspector_id) {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [
          booking.inspector_id,
          'Jadwal Inspeksi Dibatalkan',
          `Booking ${booking.booking_number} yang ditugaskan kepada Anda telah dibatalkan oleh kustomer.`,
          'warning',
          bookingId
        ]
      );
      tanpaTunggu(emailKabar.bookingDibatalkanKeInspektor(bookingId, booking.inspector_id, 'customer'));
    }

    // Email pemberitahuan pembatalan (fail-safe). Booking lunas sudah dikirimi
    // email rincian refund oleh buatRefundUntukPembatalan, jadi tidak dobel.
    if (!hasilRefund) {
      try {
        const [users] = await db.execute('SELECT name, email FROM users WHERE id = ?', [booking.customer_id]);
        if (users.length > 0 && users[0].email) {
          await sendEmail({
            to: users[0].email,
            subject: `Pembatalan Booking ${booking.booking_number} — AutoVision`,
            html: emailTemplate({
              title: 'Booking Anda Telah Dibatalkan',
              name: users[0].name,
              lines: [`Pemesanan inspeksi Anda telah berhasil dibatalkan.`],
              info: [
                ['Nomor booking', booking.booking_number],
                ['Alasan', reason || 'Atas permintaan Anda'],
              ],
              button: { label: 'Buat Booking Baru', url: linkWeb('/customer/booking/new') },
              afterLines: ['Anda dapat membuat pemesanan baru kapan saja melalui website AutoVision.'],
            }),
          });
        }
      } catch (e) {
        console.error('[email] cancelBooking:', e.message);
      }
    }

    res.json({
      message: hasilRefund
        ? (hasilRefund.eligible
            ? `Booking dibatalkan. Dana Rp ${Number(hasilRefund.amount).toLocaleString('id-ID')} akan dikembalikan ke rekening Anda dalam 1–3 hari kerja.`
            : 'Booking dibatalkan. Sesuai S&K, dana tidak dikembalikan karena pembatalan kurang dari 24 jam sebelum jadwal.')
        : 'Booking berhasil dibatalkan',
      status: 'cancelled',
      refund: hasilRefund
        ? { eligible: hasilRefund.eligible, amount: hasilRefund.amount, percent: hasilRefund.percent, note: hasilRefund.note }
        : null,
    });
  } catch (error) {
    console.error('Cancel booking error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Customer melengkapi rekening tujuan refund (mis. booking lunas yang
//          dibatalkan oleh admin, sehingga rekening belum pernah diisi)
// @route   PUT /api/bookings/:id/refund-account
// @access  Private (Customer pemilik booking)
const updateRefundAccount = async (req, res) => {
  try {
    const bookingId = req.params.id;
    const bank = {
      bank_name: (req.body.bank_name || '').toString().trim().slice(0, 60),
      bank_account_number: (req.body.bank_account_number || '').toString().trim().slice(0, 40),
      bank_account_name: (req.body.bank_account_name || '').toString().trim().slice(0, 100),
    };
    if (!bank.bank_name || !bank.bank_account_number || !bank.bank_account_name) {
      return res.status(400).json({ message: 'Nama bank, nomor rekening, dan nama pemilik wajib diisi.' });
    }
    const [rows] = await db.execute(
      `SELECT r.id, r.status, b.customer_id, b.booking_number
       FROM refunds r JOIN bookings b ON r.booking_id = b.id
       WHERE r.booking_id = ?`,
      [bookingId]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Data refund untuk booking ini tidak ditemukan.' });
    const rf = rows[0];
    if (req.user.role !== 'customer' || Number(rf.customer_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Anda tidak berhak mengubah data refund ini.' });
    }
    if (!['pending', 'processing'].includes(rf.status)) {
      return res.status(400).json({ message: 'Refund ini sudah final sehingga rekening tidak dapat diubah.' });
    }
    await db.execute(
      'UPDATE refunds SET bank_name = ?, bank_account_number = ?, bank_account_name = ? WHERE id = ?',
      [bank.bank_name, bank.bank_account_number, bank.bank_account_name, rf.id]
    );
    const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
    for (const a of admins) {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [a.id, 'Rekening Refund Diisi',
         `Customer melengkapi rekening refund untuk booking ${rf.booking_number}.`, 'payment', bookingId]
      );
    }
    res.json({ message: 'Rekening tujuan refund tersimpan.' });
  } catch (e) {
    console.error('[booking] updateRefundAccount:', e.message);
    res.status(500).json({ message: 'Gagal menyimpan rekening refund.' });
  }
};

// @desc    Inspektor MENERIMA tugas -> status confirmed
// @route   PUT /api/bookings/:id/accept
// @access  Private (Inspector)
const acceptJob = async (req, res) => {
  const booking_id = req.params.id;
  try {
    const [rows] = await db.execute(
      'SELECT customer_id, inspector_id, booking_number, status FROM bookings WHERE id = ?',
      [booking_id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Booking tidak ditemukan' });
    const bk = rows[0];
    if (req.user.role !== 'inspector' || bk.inspector_id !== req.user.id) {
      return res.status(403).json({ message: 'Anda bukan inspektor yang ditugaskan untuk booking ini' });
    }
    // Tanpa pengecekan ini, menerima ulang bisa "menghidupkan" booking yang
    // sudah batal/selesai menjadi confirmed.
    if (['cancelled', 'completed', 'pending_review'].includes(bk.status)) {
      return res.status(409).json({ message: 'Tugas ini tidak dapat diterima pada status saat ini.' });
    }
    // Status hanya naik ke confirmed dari pending/confirmed. Untuk booking yang
    // sedang dijadwalkan ulang atau sedang berjalan (inspektor pengganti),
    // statusnya dipertahankan; cukup tandai sudah diterima.
    await db.execute(
      `UPDATE bookings SET inspector_accepted = 1,
         status = IF(status IN ('pending', 'confirmed'), 'confirmed', status)
       WHERE id = ?`,
      [booking_id]
    );
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
      [bk.customer_id, 'Inspeksi Terkonfirmasi',
       `Inspektor telah menerima tugas untuk booking ${bk.booking_number}. Jadwal Anda kini terkonfirmasi.`,
       'success', booking_id]
    );
    tanpaTunggu(emailKabar.jadwalTerkonfirmasi(booking_id));
    res.json({ message: 'Tugas diterima', status: ['pending', 'confirmed'].includes(bk.status) ? 'confirmed' : bk.status });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Inspektor MENOLAK tugas -> lepas penugasan, kembali ke pending
// @route   PUT /api/bookings/:id/reject
// @access  Private (Inspector)
const rejectJob = async (req, res) => {
  const booking_id = req.params.id;
  try {
    const [rows] = await db.execute(
      'SELECT inspector_id, booking_number, rejected_by, status FROM bookings WHERE id = ?',
      [booking_id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Booking tidak ditemukan' });
    const bk = rows[0];
    if (req.user.role !== 'inspector' || bk.inspector_id !== req.user.id) {
      return res.status(403).json({ message: 'Anda bukan inspektor yang ditugaskan untuk booking ini' });
    }
    // Inspeksi yang sudah dimulai/selesai tidak boleh ditolak (gunakan
    // "Lapor Kendala" bila ada masalah di lapangan).
    if (['in_progress', 'pending_review', 'completed', 'cancelled'].includes(bk.status)) {
      return res.status(409).json({ message: 'Tugas ini tidak dapat ditolak pada status saat ini. Gunakan "Lapor Kendala" bila ada masalah.' });
    }

    // Catat inspektor yang menolak agar admin tidak menugaskannya kembali
    // tanpa disadari. Disimpan sebagai daftar id dipisah koma.
    const penolak = String(bk.rejected_by || '')
      .split(',').map((s) => s.trim()).filter(Boolean);
    if (!penolak.includes(String(req.user.id))) penolak.push(String(req.user.id));

    await db.execute(
      // Usulan jadwal ulang yang masih menunggu customer tidak ikut dihapus.
      `UPDATE bookings SET inspector_id = NULL, inspector_accepted = 0,
         status = IF(status = 'reschedule_pending', status, 'pending'), rejected_by = ?
       WHERE id = ?`,
      [penolak.join(','), booking_id]
    );
    // Beri tahu semua admin untuk menugaskan ulang
    const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
    for (const a of admins) {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [a.id, 'Tugas Ditolak Inspektor',
         `Inspektor menolak tugas booking ${bk.booking_number}. Mohon tugaskan inspektor lain.`,
         'warning', booking_id]
      );
    }
    tanpaTunggu(emailKabar.tugasDitolak(booking_id, req.user.id));
    res.json({ message: 'Tugas ditolak', status: 'pending' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Inspektor lapor kendala -> status needs_reschedule (admin memutuskan)
// @route   PUT /api/bookings/:id/report-issue
// @access  Private (Inspector)
const reportIssue = async (req, res) => {
  try {
    const booking_id = req.params.id;
    const reason = (req.body.reason || '').toString().trim().slice(0, 255);
    if (!reason) return res.status(400).json({ message: 'Alasan kendala wajib diisi.' });
    const [rows] = await db.execute(
      'SELECT inspector_id, customer_id, booking_number, status FROM bookings WHERE id = ?',
      [booking_id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Booking tidak ditemukan' });
    const bk = rows[0];
    if (req.user.role !== 'inspector' || bk.inspector_id !== req.user.id) {
      return res.status(403).json({ message: 'Anda bukan inspektor yang ditugaskan untuk booking ini' });
    }
    if (['completed', 'cancelled', 'pending_review'].includes(bk.status)) {
      return res.status(400).json({ message: 'Booking ini sudah selesai/dibatalkan atau hasilnya sedang diverifikasi.' });
    }
    await db.execute(
      'UPDATE bookings SET status = "needs_reschedule", issue_reason = ? WHERE id = ?',
      [reason, booking_id]
    );
    // Notifikasi admin
    const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
    for (const a of admins) {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [a.id, 'Inspeksi Terkendala',
         `Inspektor melaporkan kendala pada booking ${bk.booking_number}: "${reason}". Mohon dijadwalkan ulang atau dibatalkan.`,
         'warning', booking_id]
      );
    }
    // Notifikasi customer
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
      [bk.customer_id, 'Inspeksi Tertunda',
       `Inspeksi (${bk.booking_number}) tertunda karena kendala di lapangan. Tim kami akan menghubungi Anda untuk penjadwalan ulang.`,
       'warning', booking_id]
    );
    tanpaTunggu(emailKabar.kendalaDilaporkan(booking_id, reason));
    res.json({ message: 'Kendala dilaporkan. Admin akan menindaklanjuti.', status: 'needs_reschedule' });
  } catch (error) {
    console.error('[booking] reportIssue:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Inspektor MULAI inspeksi -> status in_progress
// @route   PUT /api/bookings/:id/start
// @access  Private (Inspector)
const startInspection = async (req, res) => {
  const booking_id = req.params.id;
  try {
    const [rows] = await db.execute(
      'SELECT customer_id, inspector_id, inspector_accepted, booking_number, status, scheduled_date, payment_status FROM bookings WHERE id = ?',
      [booking_id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Booking tidak ditemukan' });
    const bk = rows[0];
    if (req.user.role !== 'inspector' || bk.inspector_id !== req.user.id) {
      return res.status(403).json({ message: 'Anda bukan inspektor yang ditugaskan untuk booking ini' });
    }
    // Prepaid: inspeksi tidak boleh dimulai sebelum booking DIBAYAR.
    if (bk.payment_status !== 'paid') {
      return res.status(402).json({
        code: 'PAYMENT_REQUIRED',
        message: 'Booking ini belum dibayar. Inspeksi baru bisa dimulai setelah customer menyelesaikan pembayaran.'
      });
    }
    if (!bk.inspector_accepted) {
      return res.status(400).json({ message: 'Terima tugas terlebih dahulu sebelum memulai inspeksi.' });
    }
    if (['cancelled', 'needs_reschedule', 'reschedule_pending'].includes(bk.status)) {
      return res.status(409).json({
        message: bk.status === 'cancelled'
          ? 'Booking ini sudah dibatalkan.'
          : 'Booking ini sedang dalam proses penjadwalan ulang.'
      });
    }
    // #33 Hanya boleh mulai TEPAT pada tanggal jadwal (dilewati saat mode sandbox).
    if (bk.scheduled_date && bk.status !== 'in_progress' && bk.status !== 'pending_review' && bk.status !== 'completed'
        && !(await sandboxUntuk(req.user.id, bk.customer_id))) {
      const toDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
      const diffDays = Math.round((toDay(bk.scheduled_date) - toDay(new Date())) / 86400000);
      if (diffDays > 0) {
        return res.status(400).json({ message: `Inspeksi hanya bisa dimulai pada tanggal jadwal: ${formatTanggal(bk.scheduled_date)}.` });
      }
      if (diffDays < 0) {
        return res.status(400).json({ message: `Jadwal (${formatTanggal(bk.scheduled_date)}) sudah terlewat. Hubungi admin untuk jadwal ulang.` });
      }
    }
    if (bk.status !== 'completed' && bk.status !== 'pending_review') {
      await db.execute('UPDATE bookings SET status = "in_progress" WHERE id = ?', [booking_id]);
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [bk.customer_id, 'Inspeksi Dimulai',
         `Inspektor telah memulai inspeksi untuk booking ${bk.booking_number}.`,
         'info', booking_id]
      );
      // Email hanya saat pertama kali dimulai (bukan saat inspektor membuka form lagi).
      if (bk.status !== 'in_progress') tanpaTunggu(emailKabar.inspeksiDimulai(booking_id));
    }
    res.json({ message: 'Inspeksi dimulai', status: 'in_progress' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Customer beri rating & ulasan inspektor (setelah inspeksi selesai)
// @route   POST /api/bookings/:id/review
// @access  Private (Customer)
const createReview = async (req, res) => {
  try {
    const booking_id = req.params.id;
    const rating = parseInt(req.body.rating, 10);
    const comment = (req.body.comment || '').toString().trim().slice(0, 500);
    if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ message: 'Rating harus antara 1 sampai 5.' });
    const [rows] = await db.execute('SELECT customer_id, inspector_id, status, booking_number FROM bookings WHERE id = ?', [booking_id]);
    if (rows.length === 0) return res.status(404).json({ message: 'Booking tidak ditemukan' });
    const bk = rows[0];
    if (bk.customer_id !== req.user.id) return res.status(403).json({ message: 'Anda bukan pemilik booking ini' });
    if (bk.status !== 'completed') return res.status(400).json({ message: 'Ulasan hanya bisa diberikan setelah inspeksi selesai.' });
    if (!bk.inspector_id) return res.status(400).json({ message: 'Booking ini belum memiliki inspektor.' });
    await db.execute(
      `INSERT INTO inspector_reviews (booking_id, inspector_id, customer_id, rating, comment)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment)`,
      [booking_id, bk.inspector_id, bk.customer_id, rating, comment]
    );
    await db.execute(
      'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
      [bk.inspector_id, 'Ulasan Baru', `Anda menerima rating ${rating}★ untuk booking ${bk.booking_number}.`, 'success', booking_id]
    );
    res.json({ message: 'Terima kasih atas ulasan Anda.', rating, comment });
  } catch (e) {
    console.error('[booking] createReview:', e.message);
    res.status(500).json({ message: 'Server error' });
  }
};


// @desc    Customer MENYETUJUI usulan jadwal ulang dari admin
// @route   PUT /api/bookings/:id/reschedule/accept
// @access  Private (Customer pemilik booking)
const acceptReschedule = async (req, res) => {
  const booking_id = req.params.id;
  try {
    const [rows] = await db.execute(
      `SELECT customer_id, inspector_id, inspector_accepted, booking_number, status,
              pending_date, pending_time, prev_status
       FROM bookings WHERE id = ?`,
      [booking_id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Booking tidak ditemukan' });
    const bk = rows[0];

    if (req.user.role !== 'customer' || Number(bk.customer_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Anda tidak berhak mengonfirmasi booking ini' });
    }
    if (bk.status !== 'reschedule_pending' || !bk.pending_date) {
      return res.status(400).json({ message: 'Tidak ada usulan jadwal ulang yang menunggu konfirmasi.' });
    }

    // Usulan disetujui: pindahkan pending_date/pending_time menjadi jadwal resmi,
    // kembalikan status ke kondisi sebelum usulan diajukan.
    // in_progress dipertahankan (inspeksi sudah ada & dilanjutkan). Selain itu
    // status dihitung ulang dari penugasan saat ini — bukan sekadar disalin,
    // karena prev_status bisa 'needs_reschedule' (laporan kendala inspektor)
    // yang akan membuat booking macet di status itu, atau 'confirmed' padahal
    // inspektor sudah diganti dan belum menerima tugas.
    const statusPulih = bk.prev_status === 'in_progress'
      ? 'in_progress'
      : (bk.inspector_id && bk.inspector_accepted ? 'confirmed' : 'pending');
    await db.execute(
      `UPDATE bookings
       SET scheduled_date = pending_date,
           scheduled_time = pending_time,
           status = ?,
           pending_date = NULL, pending_time = NULL,
           reschedule_reason = NULL, prev_status = NULL,
           reminder_h1_sent = 0, reminder_soon_sent = 0
       WHERE id = ?`,
      [statusPulih, booking_id]
    );

    const jadwalBaru = `${formatTanggal(bk.pending_date)} pukul ${String(bk.pending_time || '').substring(0, 5)}`;

    const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
    for (const a of admins) {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [a.id, 'Jadwal Ulang Disetujui',
         `Customer menyetujui jadwal baru untuk booking ${bk.booking_number}: ${jadwalBaru}.`,
         'success', booking_id]
      );
    }
    if (bk.inspector_id) {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [bk.inspector_id, 'Jadwal Inspeksi Berubah',
         `Jadwal booking ${bk.booking_number} berubah menjadi ${jadwalBaru}.`,
         'warning', booking_id]
      );
    }
    tanpaTunggu(emailKabar.jadwalUlangDijawab(booking_id, true));

    res.json({ message: 'Jadwal baru dikonfirmasi.', status: statusPulih });
  } catch (error) {
    console.error('[booking] acceptReschedule:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Customer MENOLAK usulan jadwal ulang dari admin
// @route   PUT /api/bookings/:id/reschedule/decline
// @access  Private (Customer pemilik booking)
const declineReschedule = async (req, res) => {
  const booking_id = req.params.id;
  const reason = (req.body?.reason || '').toString().trim();
  try {
    const [rows] = await db.execute(
      `SELECT customer_id, inspector_id, booking_number, status, pending_date, prev_status
       FROM bookings WHERE id = ?`,
      [booking_id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Booking tidak ditemukan' });
    const bk = rows[0];

    if (req.user.role !== 'customer' || Number(bk.customer_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Anda tidak berhak mengonfirmasi booking ini' });
    }
    if (bk.status !== 'reschedule_pending' || !bk.pending_date) {
      return res.status(400).json({ message: 'Tidak ada usulan jadwal ulang yang menunggu konfirmasi.' });
    }

    // Usulan ditolak: usulan dibuang, jadwal LAMA tetap berlaku, dan booking
    // masuk 'needs_reschedule' agar admin mengusulkan jadwal lain.
    // Booking TIDAK dibatalkan — pembatalan adalah keputusan terpisah.
    await db.execute(
      `UPDATE bookings
       SET status = 'needs_reschedule',
           pending_date = NULL, pending_time = NULL,
           prev_status = NULL,
           reschedule_reason = ?
       WHERE id = ?`,
      [reason || 'Customer menolak usulan jadwal', booking_id]
    );

    const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
    for (const a of admins) {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, ?)',
        [a.id, 'Usulan Jadwal Ditolak',
         `Customer menolak usulan jadwal untuk booking ${bk.booking_number}${reason ? `. Alasan: ${reason}` : ''}. Mohon usulkan jadwal lain.`,
         'warning', booking_id]
      );
    }
    tanpaTunggu(emailKabar.jadwalUlangDijawab(booking_id, false, reason));

    res.json({ message: 'Usulan jadwal ditolak.', status: 'needs_reschedule' });
  } catch (error) {
    console.error('[booking] declineReschedule:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// ─── Harga penawaran penjual (penilaian kesesuaian harga) ──────────────────────
// null = tidak diisi, false = tidak valid, angka = nominal rupiah.
function bacaHargaPenawaran(v) {
  if (v === undefined || v === null || v === '' || Number(v) === 0) return null;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1000000 || n > 100000000000) return false;
  return n;
}

// @desc    Customer mengubah harga yang ditawarkan penjual sebelum laporan terbit
// @route   PUT /api/bookings/:id/harga-penawaran
const ubahHargaPenawaran = async (req, res) => {
  try {
    const harga = bacaHargaPenawaran(req.body?.asking_price);
    if (harga === false) {
      return res.status(400).json({ message: 'Harga penawaran minimal Rp 1.000.000 dan maksimal Rp 100 miliar.' });
    }
    const [[bk]] = await db.execute(
      `SELECT b.customer_id, b.status, i.status AS status_laporan
         FROM bookings b LEFT JOIN inspections i ON i.booking_id = b.id
        WHERE b.id = ?`,
      [req.params.id]
    );
    if (!bk || bk.customer_id !== req.user.id) {
      return res.status(404).json({ message: 'Booking tidak ditemukan.' });
    }
    if (bk.status === 'cancelled' || bk.status === 'completed' || bk.status_laporan === 'completed') {
      return res.status(409).json({ message: 'Harga penawaran tidak dapat diubah setelah laporan terbit atau booking dibatalkan.' });
    }
    await db.execute('UPDATE bookings SET asking_price = ? WHERE id = ?', [harga, req.params.id]);
    res.json({ message: harga ? 'Harga penawaran disimpan.' : 'Harga penawaran dihapus.', asking_price: harga });
  } catch (e) {
    console.error('[booking] harga penawaran:', e.message);
    res.status(500).json({ message: 'Gagal menyimpan harga penawaran.' });
  }
};

module.exports = {
  ubahHargaPenawaran,
  updateRefundAccount, createBooking, getBookings, getBookingById, cancelBooking, acceptJob, rejectJob, startInspection, reportIssue, createReview, acceptReschedule, declineReschedule };
