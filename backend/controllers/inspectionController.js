const db = require('../config/db');
const { sendEmail, emailTemplate, linkWeb } = require('../utils/sendEmail');
// Estimasi harga jual diisi manual oleh inspektor (perhitungan otomatis dari harga dasar varian sudah dihapus).
const { logActivity } = require('../utils/activityLog');
const { creditInspectorEarning } = require('./walletController');
const { sandboxUntuk } = require('../utils/sandbox');
const { simpanDenganNomorBaru } = require('../utils/nomorUrut');
const { formatTanggal } = require('../utils/tanggal');

// Nama kendaraan untuk notifikasi/email. Booking berbasis paket tidak punya
// merek/model, jadi pakai identitas yang diisi inspektor, lalu nama paket.
const namaKendaraan = (b) => (b && (String(b.vehicle_name || '').trim() || b.category_name)) || 'kendaraan Anda';

// @desc    Start inspection
// @route   POST /api/inspections/:bookingId/start
// @access  Private (Inspector)
const startInspection = async (req, res) => {
  const { bookingId } = req.params;
  const inspectorId = req.user.id;
  const isAdmin = req.user.role === 'admin';

  try {
    // 1. Booking harus ada dan milik inspektor ini. Dicek PALING DULU agar
    //    inspektor lain tidak bisa membaca data inspeksi orang lain.
    const [bookings] = await db.execute(
      `SELECT b.*, cb.name AS brand_name, cm.name AS model_name
       FROM bookings b
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
       WHERE b.id = ?`,
      [bookingId]
    );
    if (bookings.length === 0 || (!isAdmin && Number(bookings[0].inspector_id) !== Number(inspectorId))) {
      return res.status(404).json({ message: 'Booking not found or not authorized to start' });
    }
    const booking = bookings[0];

    // 2. Inspeksi yang sudah ada: kembalikan datanya (lanjut mengisi / lihat laporan).
    const [existing] = await db.execute(
      'SELECT * FROM inspections WHERE booking_id = ?',
      [bookingId]
    );
    if (existing.length > 0) {
      return res.json({
        message: 'Inspection already in progress',
        id: existing[0].id,
        inspection_number: existing[0].inspection_number,
        data: existing[0]
      });
    }

    // 3. Syarat memulai inspeksi BARU.
    if (['cancelled', 'needs_reschedule', 'reschedule_pending', 'completed', 'pending_review'].includes(booking.status)) {
      const alasan = {
        cancelled: 'Booking ini sudah dibatalkan.',
        needs_reschedule: 'Booking ini sedang menunggu penjadwalan ulang oleh admin.',
        reschedule_pending: 'Booking ini sedang menunggu konfirmasi jadwal ulang dari customer.',
        completed: 'Booking ini sudah selesai.',
        pending_review: 'Hasil inspeksi booking ini sedang diverifikasi admin.',
      }[booking.status];
      return res.status(409).json({ message: alasan });
    }

    // Prepaid: inspeksi tidak boleh dimulai sebelum booking DIBAYAR.
    if (booking.payment_status !== 'paid') {
      return res.status(402).json({
        code: 'PAYMENT_REQUIRED',
        message: 'Booking ini belum dibayar. Inspeksi baru bisa dimulai setelah customer menyelesaikan pembayaran.'
      });
    }

    if (!isAdmin && !booking.inspector_accepted) {
      return res.status(400).json({ message: 'Terima tugas terlebih dahulu sebelum memulai inspeksi.' });
    }

    // #33 Inspeksi hanya boleh dimulai TEPAT pada tanggal jadwal. Bila booking
    // sudah berstatus in_progress (inspektor sudah menekan "Mulai" pada hari H),
    // pengecekan tanggal dilewati agar pengisian bisa dilanjutkan.
    // Mode sandbox: pemeriksaan tanggal dilewati (uji coba & screenshot).
    if (booking.scheduled_date && booking.status !== 'in_progress' && !(await sandboxUntuk(req.user.id, booking.customer_id))) {
      const toDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
      const today = toDay(new Date());
      const sched = toDay(booking.scheduled_date);
      const diffDays = Math.round((sched - today) / 86400000); // >0: masih akan datang
      if (diffDays > 0) {
        return res.status(400).json({
          message: `Inspeksi hanya bisa dimulai pada tanggal jadwal: ${formatTanggal(booking.scheduled_date)}.`
        });
      }
      if (diffDays < 0) {
        return res.status(400).json({
          message: `Jadwal inspeksi (${formatTanggal(booking.scheduled_date)}) sudah terlewat. Hubungi admin untuk penjadwalan ulang.`
        });
      }
    }

    // 4. Buat record inspeksi (identitas awal diambil dari booking bila ada).
    //    UNIQUE(booking_id) menolak baris kedua bila ada dua permintaan
    //    bersamaan; dalam kasus itu kembalikan baris yang sudah dibuat.
    //    Nomor inspeksi bermakna, mis. INS-MBL-26-0001 (jenis kendaraan, tahun, urutan pada tahun itu).
    let result, inspection_number;
    try {
      result = await simpanDenganNomorBaru('INS', 'inspections', 'inspection_number', booking.vehicle_type, async (nomor) => {
        const [hasil] = await db.execute(
          `INSERT INTO inspections (
            inspection_number, booking_id, inspector_id, status, deadline_at,
            plate_number, brand, model, year, vehicle_type
          ) VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR), ?, ?, ?, ?, ?)`,
          [
            nomor, bookingId, booking.inspector_id || inspectorId, 'in_progress',
            booking.plate_number || null, booking.brand_name || '', booking.model_name || '',
            null, booking.vehicle_type || 'mobil'
          ]
        );
        inspection_number = nomor;
        return hasil;
      });
    } catch (e) {
      if (e && e.code === 'ER_DUP_ENTRY') {
        const [again] = await db.execute('SELECT * FROM inspections WHERE booking_id = ?', [bookingId]);
        if (again.length > 0) {
          return res.json({
            message: 'Inspection already in progress',
            id: again[0].id,
            inspection_number: again[0].inspection_number,
            data: again[0]
          });
        }
      }
      throw e;
    }

    // 5. Update booking status
    await db.execute('UPDATE bookings SET status = "in_progress" WHERE id = ?', [bookingId]);

    res.json({
        message: 'Inspection started',
        id: result.insertId,
        inspection_number
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update inspection data
// @route   PUT /api/inspections/:id
// @access  Private (Inspector)
const updateInspection = async (req, res) => {
  const inspectionId = req.params.id;
  const data = req.body; // Contains partial inspection data

  try {
    // Hanya inspektor pemilik yang boleh mengubah, dan hanya selama inspeksi
    // masih dikerjakan. Laporan yang sudah dikirim (pending_review) atau sudah
    // diverifikasi (completed) terkunci agar isinya tidak berubah diam-diam.
    const [own] = await db.execute('SELECT inspector_id, status FROM inspections WHERE id = ?', [inspectionId]);
    if (own.length === 0) {
      return res.status(404).json({ message: 'Inspection not found' });
    }
    if (req.user.role !== 'admin' && Number(own[0].inspector_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Anda tidak berhak mengubah inspeksi ini.' });
    }
    if (!['in_progress', 'pending'].includes(own[0].status)) {
      return res.status(409).json({
        code: 'INSPECTION_LOCKED',
        message: own[0].status === 'completed'
          ? 'Laporan sudah diverifikasi admin dan tidak dapat diubah lagi.'
          : 'Laporan sedang diverifikasi admin. Perubahan hanya bisa dilakukan bila admin mengembalikannya untuk revisi.'
      });
    }

    // Dynamically build update query based on provided fields
    const allowedFields = [
      'plate_number', 'brand', 'model', 'variant', 'car_brand_id', 'car_model_id', 'car_variant_id', 'transmission', 'year',
      'engine_size', 'chassis_number', 'engine_number', 'exterior_color',
      'interior_color', 'interior_material', 'fuel', 'odometer', 'odometer_unit', 'tax_valid_until',
      'ownership', 'ownership_number', 'last_service_km', 'last_service_date',
      'interior_score', 'exterior_score', 'engine_score', 'kakikaki_score', 'overall_score',
      'notes', 'recommendations', 'estimated_price', 'exterior_checklist',
      'interior_checklist', 'engine_checklist', 'kakikaki_checklist', 'body_diagram', 'images', 'repair_items',
      'body_panels', 'vin', 'vin_manufacturer',
      'samsat_status', 'samsat_screenshot', 'recommended_workshops', 'vehicle_config'
    ];

    // Fitur 2: bila VIN dikirim, decode manufacturer di server (otoritatif).
    if (typeof data.vin === 'string' && data.vin.trim() !== '') {
      const { decodeWMI } = require('../utils/vinDecoder');
      data.vin = data.vin.trim().toUpperCase();
      data.vin_manufacturer = decodeWMI(data.vin) || null;
    }

    let updateQuery = 'UPDATE inspections SET ';
    let updateParams = [];

    Object.keys(data).forEach((key) => {
      if (allowedFields.includes(key)) {
        updateQuery += `${key} = ?, `;
        // Handle JSON fields
        if (['exterior_checklist', 'interior_checklist', 'engine_checklist', 'kakikaki_checklist', 'body_diagram', 'images', 'repair_items', 'body_panels', 'recommended_workshops', 'vehicle_config'].includes(key)) {
          updateParams.push(JSON.stringify(data[key]));
        } else if (['odometer', 'year', 'last_service_km', 'estimated_price'].includes(key) && (data[key] === "" || data[key] === null)) {
          updateParams.push(null);
        } else if (['tax_valid_until', 'last_service_date'].includes(key) && (data[key] === "" || data[key] === null)) {
          updateParams.push(null);
        } else {
          updateParams.push(data[key]);
        }
      }
    });

    if (updateParams.length === 0) {
      return res.status(400).json({ message: 'No valid fields provided for update' });
    }

    updateQuery = updateQuery.slice(0, -2) + ' WHERE id = ?';
    updateParams.push(inspectionId);

    console.log("Saving Inspection data:", { inspectionId, inspectorId: req.user.id });
    console.log("Update Params Count:", updateParams.length);

    const [result] = await db.execute(updateQuery, updateParams);

    if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'Inspection not found' });
    }

    res.json({ message: 'Inspection updated successfully' });
  } catch (error) {
    console.error("Update Inspection Error:", error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Complete inspection
// @route   POST /api/inspections/:id/complete
// @access  Private (Inspector)
const completeInspection = async (req, res) => {
  const inspectionId = req.params.id;

  try {
    const [inspections] = await db.execute(
      'SELECT booking_id, vin, samsat_status, status FROM inspections WHERE id = ? AND inspector_id = ?',
      [inspectionId, req.user.id]
    );

    if (inspections.length === 0) {
      return res.status(404).json({ message: 'Inspection not found' });
    }
    if (inspections[0].status !== 'in_progress') {
      return res.status(409).json({
        message: inspections[0].status === 'completed'
          ? 'Laporan ini sudah diverifikasi admin.'
          : 'Laporan ini sudah dikirim dan sedang menunggu verifikasi admin.'
      });
    }

    // (#7) VIN wajib & valid; (#8) Samsat wajib Valid/Tidak Valid
    const vinVal = (inspections[0].vin || '').trim().toUpperCase();
    const validVin = vinVal.length === 17 && !/[IOQ]/.test(vinVal) && /^[A-HJ-NPR-Z0-9]{17}$/.test(vinVal);
    if (!validVin) {
      return res.status(400).json({ message: 'VIN wajib diverifikasi (17 karakter valid) sebelum menyelesaikan inspeksi.' });
    }
    if (!['valid', 'tidak_valid'].includes(inspections[0].samsat_status)) {
      return res.status(400).json({ message: 'Status Samsat wajib dipilih (Valid / Tidak Valid).' });
    }

    const bookingId = inspections[0].booking_id;

    const [bookingDetails] = await db.execute(
      `SELECT b.customer_id, b.inspector_id, b.vehicle_type, b.booking_number,
              CONCAT_WS(' ',
                COALESCE(NULLIF(i.brand, ''), cb.name),
                COALESCE(NULLIF(i.model, ''), cm.name)) AS vehicle_name,
              vcat.name AS category_name
       FROM bookings b
       LEFT JOIN inspections i ON i.booking_id = b.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       WHERE b.id = ?`,
      [bookingId]
    );

    const booking = bookingDetails[0];

    // Inspektor selesai -> status menunggu verifikasi admin (bukan langsung completed)
    await db.execute(
      'UPDATE inspections SET status = "pending_review", submitted_late = IF(NOW() > deadline_at, 1, submitted_late) WHERE id = ?',
      [inspectionId]
    );

    await db.execute(
      'UPDATE bookings SET status = "pending_review" WHERE id = ?',
      [bookingId]
    );

    // Notifikasi ke SEMUA admin untuk verifikasi hasil, ditambah email ke admin
    // (tidak ditunggu agar inspektor langsung mendapat balasan; lihat utils/emailAdmin.js).
    require('../utils/emailAdmin').laporanMasuk(bookingId).catch((e) => console.error('[inspection] email admin:', e.message));
    const [admins] = await db.execute('SELECT id FROM users WHERE role = "admin"');

    for (const admin of admins) {
      await db.execute(
        `INSERT INTO notifications (user_id, title, message, type, booking_id) 
         VALUES (?, ?, ?, ?, ?)`,
        [
          admin.id,
          'Verifikasi Hasil Inspeksi',
          `Hasil inspeksi ${namaKendaraan(booking)} (${booking.booking_number}) menunggu verifikasi Anda.`,
          'info',
          bookingId
        ]
      );
    }

    res.json({ message: 'Inspection submitted for admin review', status: 'pending_review' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getInspectionByBookingId = async (req, res) => {
    const { bookingId } = req.params;
    try {
        const [inspections] = await db.execute(
            'SELECT * FROM inspections WHERE booking_id = ?',
            [bookingId]
        );

        if (inspections.length === 0) {
            return res.status(404).json({ message: 'Inspection not found' });
        }

        const inspection = inspections[0];

        // Kustomer hanya boleh melihat laporan yang sudah diverifikasi admin (completed).
        // Admin & inspektor boleh melihat kapan saja (untuk verifikasi/revisi).
        if (req.user.role === 'customer') {
            const [[bk]] = await db.execute('SELECT customer_id, payment_status FROM bookings WHERE id = ?', [bookingId]);
            if (!bk || bk.customer_id !== req.user.id) {
                return res.status(403).json({ message: 'Anda tidak berhak mengakses laporan ini.' });
            }
            if (inspection.status !== 'completed') {
                return res.status(403).json({
                    message: 'Laporan belum tersedia. Hasil inspeksi masih menunggu verifikasi admin.'
                });
            }
            if (bk.payment_status !== 'paid') {
                return res.status(402).json({
                    code: 'PAYMENT_REQUIRED',
                    message: 'Selesaikan pembayaran terlebih dahulu untuk membuka hasil inspeksi.'
                });
            }
        }
        if (req.user.role === 'inspector' && inspection.inspector_id !== req.user.id) {
            return res.status(403).json({ message: 'Anda tidak berhak mengakses laporan ini.' });
        }

        res.json(inspection);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Generate & download inspection PDF
// @route   GET /api/inspections/:id/pdf
// @access  Private (customer, inspector, admin)
const { generateInspectionPDF } = require('../utils/generateInspectionPDF');

const downloadInspectionPDF = async (req, res) => {
  const inspectionId = req.params.id;

  try {
    // Fetch inspection
    const [inspections] = await db.execute(
      'SELECT * FROM inspections WHERE id = ?',
      [inspectionId]
    );

    if (inspections.length === 0) {
      return res.status(404).json({ message: 'Inspection not found' });
    }

    const inspection = inspections[0];

    // Authorization check
    if (req.user.role === 'inspector' && inspection.inspector_id !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    // Fetch booking + inspector name + brand/model
    const [bookings] = await db.execute(
      `SELECT b.*, 
              cb.name as brand_name, 
              cm.name as model_name,
              vcat.name as category_name,
              u.name  as inspector_name,
              cu.name as customer_name
       FROM bookings b
       LEFT JOIN car_brands cb  ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_models cm  ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       LEFT JOIN users u   ON b.inspector_id   = u.id
       JOIN users cu        ON b.customer_id   = cu.id
       WHERE b.id = ?`,
      [inspection.booking_id]
    );

    if (bookings.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    const booking = bookings[0];

    // If customer, verify ownership + hanya laporan completed
    if (req.user.role === 'customer') {
      if (booking.customer_id !== req.user.id) {
        return res.status(403).json({ message: 'Not authorized' });
      }
      if (inspection.status !== 'completed') {
        return res.status(403).json({ message: 'Laporan belum tersedia (menunggu verifikasi admin).' });
      }
      if (booking.payment_status !== 'paid') {
        return res.status(402).json({ code: 'PAYMENT_REQUIRED', message: 'Selesaikan pembayaran untuk mengunduh laporan.' });
      }
    }

    // Bangun gambar diagram bodi (kustom dari admin) sesuai TIPE & TAMPAK
    let diagramImages = {};
    try {
      const [setRows] = await db.execute('SELECT setting_key, setting_value FROM app_settings');
      const S = {};
      setRows.forEach(r => { S[r.setting_key] = r.setting_value; });
      const nm = (booking.category_name || '').toLowerCase();
      const isMtr = booking.vehicle_type === 'motor';
      let cfg = {};
      try { cfg = typeof inspection.vehicle_config === 'string' ? JSON.parse(inspection.vehicle_config) : (inspection.vehicle_config || {}); } catch (e) { cfg = {}; }
      const carType = () => cfg.bodytype || (nm.includes('sedan') ? 'sedan' : nm.includes('suv') ? 'suv' : (nm.includes('mpv') || nm.includes('van')) ? 'mpv' : (nm.includes('lcgc') || nm.includes('city')) ? 'lcgc' : (nm.includes('komersial') || nm.includes('niaga')) ? 'komersial' : (nm.includes('premium') || nm.includes('mewah')) ? 'premium' : 'mobil');
      const motorType = () => cfg.motortype || (nm.includes('matic') || nm.includes('skutik') ? 'matic' : (nm.includes('bebek') || nm.includes('underbone')) ? 'bebek' : nm.includes('trail') ? 'trail' : nm.includes('sport') ? 'sport' : 'motor');
      const typeKey = isMtr ? motorType() : carType();
      const kind = isMtr ? 'motor' : 'mobil';
      // Urutan fallback DISAMAKAN dengan web (InspectorInspection & CustomerInspectionReport):
      //   gambar tampak ini (tipe spesifik -> kelas) -> gambar tampak ATAS -> diagram_<kind>.
      // diagramImages[v] hanya berisi gambar LANGSUNG milik tampak tsb (menentukan
      // tampak mana yang dirender di PDF); _fallback dipakai saat tampak punya titik
      // kerusakan tapi tidak punya gambar sendiri — persis perilaku web.
      const pick = (view) => S[`diagram_${typeKey}_${view}`] || S[`diagram_${kind}_${view}`] || '';
      ['atas', 'depan', 'belakang', 'kiri', 'kanan'].forEach(v => {
        diagramImages[v] = pick(v);
      });
      diagramImages._fallback = pick('atas') || S[`diagram_${kind}`] || '';
    } catch (e) { diagramImages = {}; }

    // Generate PDF buffer
    const pdfBuffer = await generateInspectionPDF(inspection, booking, diagramImages);

    const filename = `Laporan-Inspeksi-${inspection.inspection_number}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.end(pdfBuffer);

  } catch (error) {
    console.error('PDF Generation Error:', error);
    res.status(500).json({ message: 'Gagal membuat PDF: ' + error.message });
  }
};

// @desc    Admin verifies (approves) an inspection result
// @route   POST /api/inspections/:id/verify
// @access  Private (Admin)
const verifyInspection = async (req, res) => {
  const inspectionId = req.params.id;

  try {
    const [inspections] = await db.execute(
      'SELECT booking_id, inspector_id, status FROM inspections WHERE id = ?',
      [inspectionId]
    );

    if (inspections.length === 0) {
      return res.status(404).json({ message: 'Inspection not found' });
    }

    if (inspections[0].status !== 'pending_review') {
      return res.status(400).json({ message: 'Inspeksi ini tidak sedang menunggu verifikasi' });
    }

    const bookingId = inspections[0].booking_id;

    const [bookingDetails] = await db.execute(
      `SELECT b.customer_id, b.inspector_id, b.vehicle_type, b.booking_number,
              CONCAT_WS(' ',
                COALESCE(NULLIF(i.brand, ''), cb.name),
                COALESCE(NULLIF(i.model, ''), cm.name)) AS vehicle_name,
              vcat.name AS category_name
       FROM bookings b
       LEFT JOIN inspections i ON i.booking_id = b.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       WHERE b.id = ?`,
      [bookingId]
    );
    const booking = bookingDetails[0];

    // Admin setuju -> inspeksi & booking jadi completed. Syarat status ikut di
    // WHERE agar dua klik "Verifikasi" bersamaan tidak diproses dua kali.
    const [upd] = await db.execute(
      'UPDATE inspections SET status = "completed", completed_at = CURRENT_TIMESTAMP WHERE id = ? AND status = "pending_review"',
      [inspectionId]
    );
    if (upd.affectedRows === 0) {
      return res.status(400).json({ message: 'Inspeksi ini tidak sedang menunggu verifikasi' });
    }
    await db.execute(
      'UPDATE bookings SET status = "completed" WHERE id = ?',
      [bookingId]
    );

    // Fee inspektor masuk ke saldo saat hasil DIVERIFIKASI (idempotent).
    await creditInspectorEarning(inspections[0].inspector_id || booking.inspector_id, bookingId, booking.vehicle_type);

    // Sekarang baru notifikasi ke kustomer bahwa laporan tersedia
    await db.execute(
      `INSERT INTO notifications (user_id, title, message, type, booking_id) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        booking.customer_id,
        'Inspeksi Selesai',
        `Laporan inspeksi untuk ${namaKendaraan(booking)} (${booking.booking_number}) telah diverifikasi dan tersedia.`,
        'success',
        bookingId
      ]
    );

    // Email ke customer: laporan sudah tersedia (fail-safe)
    try {
      const [users] = await db.execute('SELECT name, email FROM users WHERE id = ?', [booking.customer_id]);
      if (users.length > 0 && users[0].email) {
        await sendEmail({
          to: users[0].email,
          subject: `Laporan Inspeksi Siap — ${booking.booking_number}`,
          html: emailTemplate({
            title: 'Laporan Inspeksi Anda Telah Tersedia',
            name: users[0].name,
            lines: [
              `Hasil inspeksi untuk <b>${namaKendaraan(booking)}</b> telah selesai diverifikasi oleh tim AutoVision.`,
            ],
            info: [['Nomor booking', booking.booking_number], ['Kendaraan', namaKendaraan(booking)]],
            button: { label: 'Lihat Laporan Inspeksi', url: linkWeb(`/customer/booking/${bookingId}/report`) },
            afterLines: [
              'Laporan berisi skor kondisi, foto, catatan inspektor, estimasi harga, dan bengkel rekomendasi. Laporan juga dapat diunduh dalam bentuk PDF.',
            ],
          }),
        });
      }
    } catch (e) {
      console.error('[email] verifyInspection:', e.message);
    }

    await logActivity(req.user?.id, 'Verifikasi Inspeksi',
      `Memverifikasi inspeksi ID ${inspectionId} (booking ID ${bookingId})`);

    res.json({ message: 'Inspeksi diverifikasi dan kustomer telah diberi tahu', status: 'completed' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Batas waktu pengisian laporan 24 jam. Dipakai fungsi revisi & getBatasWaktu di bawah;
// startInspection dan completeInspection menulis aturan yang sama langsung di SQL-nya.
const { BATAS_INSPEKSI_JAM, SQL_BATAS_BARU, sqlSisaDetik } = require('../utils/batasInspeksi');

// @desc    Admin rejects an inspection (requests revision)
// @route   POST /api/inspections/:id/reject
// @access  Private (Admin)
const rejectInspection = async (req, res) => {
  const inspectionId = req.params.id;
  const { reason } = req.body;

  try {
    const [inspections] = await db.execute(
      'SELECT booking_id, inspector_id, status FROM inspections WHERE id = ?',
      [inspectionId]
    );

    if (inspections.length === 0) {
      return res.status(404).json({ message: 'Inspection not found' });
    }

    if (inspections[0].status !== 'pending_review') {
      return res.status(400).json({ message: 'Inspeksi ini tidak sedang menunggu verifikasi' });
    }

    const { booking_id: bookingId, inspector_id: inspectorId } = inspections[0];

    const [bookingDetails] = await db.execute(
      'SELECT booking_number FROM bookings WHERE id = ?',
      [bookingId]
    );
    const bookingNumber = bookingDetails[0]?.booking_number || '';

    // Dikembalikan ke inspektor untuk revisi; inspektor diberi 24 jam baru
    // (pengingat & penanda notifikasi terlambat diulang dari awal).
    await db.execute(
      `UPDATE inspections
          SET status = "in_progress", deadline_at = ${SQL_BATAS_BARU},
              deadline_reminded = 0, late_notified = 0
        WHERE id = ?`,
      [inspectionId]
    );
    await db.execute(
      'UPDATE bookings SET status = "in_progress" WHERE id = ?',
      [bookingId]
    );

    // Notifikasi ke inspektor
    await db.execute(
      `INSERT INTO notifications (user_id, title, message, type, booking_id) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        inspectorId,
        'Revisi Hasil Inspeksi',
        `Hasil inspeksi ${bookingNumber} perlu diperbaiki${reason ? `. Catatan admin: ${String(reason).trim().replace(/[.\s]+$/, '')}.` : '.'} Kirim kembali dalam ${BATAS_INSPEKSI_JAM} jam.`,
        'warning',
        bookingId
      ]
    );
    // ...dan email ke inspektor (tidak ditunggu)
    require('../utils/emailKabar').revisiLaporan(bookingId, reason, BATAS_INSPEKSI_JAM)
      .catch((e) => console.error('[inspection] email revisi:', e.message));

    await logActivity(req.user?.id, 'Menolak/Revisi Inspeksi',
      `Mengembalikan inspeksi ID ${inspectionId} ke inspektor untuk revisi${reason ? ` (alasan: ${reason})` : ''}`);

    res.json({ message: 'Inspeksi dikembalikan ke inspektor untuk revisi', status: 'in_progress' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// ─── Fitur 3: Compare Cars ──────────────────────────────────────────────────
// Membandingkan maksimal 3 hasil inspeksi milik customer (status completed).
// Menggunakan data inspeksi nyata (tanpa dummy). Kelistrikan & Kaki-kaki
// diturunkan dari item checklist existing.
const LETTER_NUM = { A: 4, B: 3, C: 2, D: 1 };
const STATUS_NUM = { baik: 4, cukup: 2.5, kurang: 1, rusak: 0.5 };
const ELECTRIC_KW = ['aki', 'kelistrikan', 'listrik', 'lampu', 'audio', 'ac', 'kabel', 'starter', 'dinamo', 'kphone', 'klakson'];
const CHASSIS_KW  = ['suspensi', 'rem', 'ban', 'velg', 'kopling', 'power steering', 'shock', 'kaki', 'gardan', 'as roda'];

const safeParse = (v) => {
  if (!v) return [];
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return []; }
};

// Rata-rata skor (0-4) dari item checklist yang labelnya cocok keyword.
const deriveScore = (checklists, keywords) => {
  const items = [].concat(...checklists.map(safeParse));
  const matched = items.filter((it) => // item N/A & tidak dapat diperiksa tidak ikut dinilai
    it && it.label && !['na', 'tidak_diperiksa'].includes(String(it.status)) && keywords.some((k) => String(it.label).toLowerCase().includes(k))
  );
  if (matched.length === 0) return null;
  const sum = matched.reduce((a, it) => a + (STATUS_NUM[String(it.status).toLowerCase()] ?? 2.5), 0);
  return Math.round((sum / matched.length) * 100) / 100;
};

const toPct = (num) => (num == null ? null : Math.round((num / 4) * 100));

const compareInspections = async (req, res) => {
  try {
    const raw = String(req.query.ids || '').split(',').map((x) => parseInt(x, 10)).filter(Boolean);
    const ids = [...new Set(raw)].slice(0, 3);
    if (ids.length < 2) {
      return res.status(400).json({ message: 'Pilih minimal 2 hasil inspeksi untuk dibandingkan.' });
    }

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT i.id, i.inspection_number, i.vehicle_type, i.overall_score, i.exterior_score,
              i.interior_score, i.engine_score, i.estimated_price,
              i.exterior_checklist, i.interior_checklist, i.engine_checklist, i.kakikaki_checklist, i.kakikaki_score, i.vehicle_config,
              i.year, i.vin, i.vin_manufacturer, i.status,
              b.customer_id,
              COALESCE(NULLIF(i.brand, ''), cb.name) AS brand_name,
              COALESCE(NULLIF(i.model, ''), cm.name) AS model_name,
              i.variant, vcat.name AS category_name
       FROM inspections i
       JOIN bookings b      ON i.booking_id = b.id
       LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN car_models cm ON cm.id = (SELECT x.car_model_id FROM inspections x WHERE x.booking_id = b.id)
       LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
       WHERE i.id IN (${placeholders})`,
      ids
    );

    // Otorisasi: customer hanya boleh membandingkan inspeksi miliknya & completed.
    const isAdmin = req.user.role === 'admin';
    const valid = rows.filter((r) =>
      r.status === 'completed' && (isAdmin || r.customer_id === req.user.id)
    );
    if (valid.length < 2) {
      return res.status(403).json({ message: 'Hasil inspeksi tidak ditemukan atau bukan milik Anda (harus sudah selesai).' });
    }
    // Mobil dan motor memakai item pemeriksaan yang berbeda, sehingga skornya tidak sebanding.
    if (new Set(valid.map((r) => r.vehicle_type)).size > 1) {
      return res.status(400).json({ message: 'Hanya kendaraan sejenis yang bisa dibandingkan (mobil dengan mobil, motor dengan motor).' });
    }

    const results = valid.map((r) => {
      const checklists = [r.exterior_checklist, r.interior_checklist, r.engine_checklist, r.kakikaki_checklist];
      const scores = {
        mesin:      toPct(LETTER_NUM[r.engine_score]   ?? null),
        kakikaki:   toPct(LETTER_NUM[r.kakikaki_score] ?? null),
        eksterior:  toPct(LETTER_NUM[r.exterior_score] ?? null),
        interior:   toPct(LETTER_NUM[r.interior_score] ?? null),
        kelistrikan: toPct(deriveScore(checklists, ELECTRIC_KW)),
        kaki_kaki:   toPct(deriveScore(checklists, CHASSIS_KW)),
        overall:    toPct(LETTER_NUM[r.overall_score]  ?? null),
      };
      // Skor gabungan untuk ranking = rata-rata EMPAT kategori utama saja
      // (mesin, kaki-kaki, eksterior, interior), sejalan dengan cara aplikasi
      // menghitung nilai keseluruhan.
      // Sengaja TIDAK menyertakan:
      //  - scores.overall     : nilai itu sendiri sudah rata-rata keempat kategori,
      //                         sehingga bila ikut dirata-rata keempatnya terhitung dua kali;
      //  - scores.kelistrikan & scores.kaki_kaki : keduanya diturunkan dari checklist
      //                         yang sama, dan kaki-kaki akan terhitung dua kali.
      // Kedua skor turunan tetap dikirim untuk DITAMPILKAN pada tabel perbandingan.
      const utama = [scores.mesin, scores.kakikaki, scores.eksterior, scores.interior]
        .filter((v) => v != null);
      const composite = utama.length
        ? Math.round(utama.reduce((a, b) => a + b, 0) / utama.length)
        : (scores.overall ?? 0);
      return {
        id: r.id,
        inspection_number: r.inspection_number,
        vehicle: `${r.brand_name || ''} ${r.model_name || ''} ${r.variant || ''}`.replace(/\s+/g, ' ').trim() || r.category_name || r.inspection_number,
        year: r.year,
        estimated_price: r.estimated_price,
        vin: r.vin,
        vin_manufacturer: r.vin_manufacturer,
        overall_letter: r.overall_score,
        scores,
        composite,
      };
    });

    // Tentukan rekomendasi: composite tertinggi, tie-break overall.
    const sorted = [...results].sort((a, b) =>
      b.composite - a.composite || (b.scores.overall || 0) - (a.scores.overall || 0)
    );
    const best = sorted[0];
    const highestScore = Math.max(...results.map((r) => r.composite));

    // Alasan rekomendasi (berbasis data nyata).
    const reasons = [];
    reasons.push(`Skor gabungan tertinggi (${best.composite}/100).`);
    if (best.overall_letter) reasons.push(`Nilai keseluruhan ${best.overall_letter}.`);
    const catLabels = { mesin: 'mesin', eksterior: 'eksterior', interior: 'interior', kelistrikan: 'kelistrikan', kaki_kaki: 'kaki-kaki' };
    // "Unggul" hanya bila nilainya LEBIH TINGGI dari semua kendaraan lain;
    // nilai yang sama (seri) tidak disebut unggul.
    Object.entries(catLabels).forEach(([key, label]) => {
      const lain = results.filter((r) => r.id !== best.id).map((r) => r.scores[key] ?? -1);
      if (best.scores[key] != null && best.scores[key] > Math.max(...lain)) {
        reasons.push(`Unggul di ${label}.`);
      }
    });

    res.json({
      results,
      recommendation: {
        recommended_id: best.id,
        recommended_vehicle: best.vehicle,
        highest_score: highestScore,
        reasons,
      },
    });
  } catch (error) {
    console.error('[compareInspections]', error.message);
    res.status(500).json({ message: 'Server error saat membandingkan inspeksi.' });
  }
};

// Riwayat inspeksi kendaraan berdasarkan VIN/rangka/plat (deteksi mobil pernah diinspeksi)
const getVinHistory = async (req, res) => {
  try {
    const q = (req.query.q || '').toString().trim();
    const excludeId = req.query.exclude;
    if (q.length < 4) return res.json({ count: 0, items: [] });
    const like = `%${q}%`;
    const params = [like, like, like];
    let sql = `SELECT id, inspection_number, brand, model, vin, plate_number, overall_score, created_at
               FROM inspections
               WHERE status = 'completed' AND (vin LIKE ? OR chassis_number LIKE ? OR plate_number LIKE ?)`;
    if (excludeId) { sql += ' AND id != ?'; params.push(excludeId); }
    sql += ' ORDER BY created_at DESC LIMIT 10';
    const [rows] = await db.execute(sql, params);
    res.json({ count: rows.length, items: rows });
  } catch (e) {
    console.error('[inspection] getVinHistory:', e.message);
    res.status(500).json({ message: 'Gagal memuat riwayat kendaraan.' });
  }
};

// @desc    Sisa waktu pengisian laporan (hitung mundur di form inspeksi)
// @route   GET /api/inspections/:id/batas-waktu
// @access  Private (Inspektor pemilik / Admin)
const getBatasWaktu = async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT i.inspector_id, i.status, i.submitted_late, ${sqlSisaDetik('i')} AS sisa_detik
         FROM inspections i WHERE i.id = ?`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Inspeksi tidak ditemukan' });
    const r = rows[0];
    if (req.user.role !== 'admin' && Number(r.inspector_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: 'Anda tidak berhak melihat inspeksi ini.' });
    }
    res.json({
      status: r.status,
      batas_jam: BATAS_INSPEKSI_JAM,
      // null bila inspeksi belum punya batas (mis. data lama yang sudah selesai)
      sisa_detik: r.sisa_detik === null ? null : Number(r.sisa_detik),
      submitted_late: !!r.submitted_late,
    });
  } catch (e) {
    console.error('[inspection] getBatasWaktu:', e.message);
    res.status(500).json({ message: 'Gagal memuat batas waktu inspeksi.' });
  }
};

module.exports = {
  startInspection, updateInspection, completeInspection,
  getInspectionByBookingId, downloadInspectionPDF,
  verifyInspection, rejectInspection,
  compareInspections, getVinHistory, getBatasWaktu
};
