// Memastikan kolom/tabel yang ditambahkan lewat migrasi (05–14) benar-benar ada.
// Dijalankan otomatis saat server start, idempotent (aman diulang). Ini jaring
// pengaman agar tidak muncul error "Unknown column ..." bila ada migrasi SQL yang
// belum sempat dijalankan manual di phpMyAdmin.
const db = require('../config/db');
const { SQL_BATAS_BARU } = require('./batasInspeksi');

async function columnExists(table, column) {
  const [r] = await db.execute(
    `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return r[0].c > 0;
}

// Menambahkan UNIQUE index bila belum ada (idempotent). Dipakai untuk mencegah
// baris ganda pada level DATABASE — jaring pengaman terakhir bila ada request
// bersamaan yang lolos pengecekan di sisi aplikasi.
async function addUniqueIndex(table, indexName, columnsSql) {
  try {
    const [r] = await db.execute(
      `SELECT COUNT(*) AS c FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
      [table, indexName]
    );
    if (r[0].c > 0) return;
    await db.execute(`ALTER TABLE \`${table}\` ADD UNIQUE KEY \`${indexName}\` (${columnsSql})`);
    console.log(`[schema] + UNIQUE ${table}.${indexName}`);
  } catch (e) {
    // Gagal biasanya karena sudah ada data ganda; cukup catat, jangan hentikan server.
    console.error(`[schema] gagal menambah UNIQUE ${table}.${indexName}:`, e.message);
  }
}

async function addColumn(table, column, definition) {
  try {
    if (!(await columnExists(table, column))) {
      await db.execute(`ALTER TABLE \`${table}\` ADD COLUMN ${definition}`);
      console.log(`[schema] + ${table}.${column}`);
    }
  } catch (e) {
    console.error(`[schema] gagal menambah ${table}.${column}:`, e.message);
  }
}

// Menambahkan satu nilai ke kolom ENUM bila belum ada (mis. status 'pending_review').
async function ensureEnumValue(table, column, value) {
  try {
    const [r] = await db.execute(
      `SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column]
    );
    if (!r.length) return;
    const t = r[0].t; // contoh: enum('pending','confirmed',...)
    if (!/^enum\(/i.test(t)) return;
    if (t.includes(`'${value}'`)) return;
    const newType = t.replace(/\)\s*$/, `,'${value}')`);
    await db.execute(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` ${newType}`);
    console.log(`[schema] + ${table}.${column} enum '${value}'`);
  } catch (e) {
    console.error(`[schema] gagal enum ${table}.${column} '${value}':`, e.message);
  }
}

// Menjadikan kolom NULL-able tanpa mengubah tipenya (baca tipe asli dari schema).
async function makeNullable(table, column) {
  try {
    const [r] = await db.execute(
      `SELECT COLUMN_TYPE AS t, IS_NULLABLE AS n FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column]
    );
    if (!r.length || r[0].n === 'YES') return;
    await db.execute(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` ${r[0].t} NULL`);
    console.log(`[schema] ${table}.${column} -> NULL`);
  } catch (e) {
    console.error(`[schema] makeNullable ${table}.${column}:`, e.message);
  }
}

async function ensureSchema() {
  try {
    // 08 — tabel pengaturan (gambar diagram bodi, dll)
    await db.execute(
      `CREATE TABLE IF NOT EXISTS app_settings (
         setting_key VARCHAR(100) PRIMARY KEY,
         setting_value TEXT,
         updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
       )`
    );

    // 05 — koordinat pin peta
    await addColumn('bookings', 'latitude', 'latitude DECIMAL(10,7) NULL');
    await addColumn('bookings', 'longitude', 'longitude DECIMAL(10,7) NULL');
    // 09 — penanda pengingat jadwal
    await addColumn('bookings', 'reminder_h1_sent', 'reminder_h1_sent TINYINT(1) NOT NULL DEFAULT 0');
    await addColumn('bookings', 'reminder_soon_sent', 'reminder_soon_sent TINYINT(1) NOT NULL DEFAULT 0');
    // 10 — nomor WA kontak
    await addColumn('bookings', 'contact_phone', 'contact_phone VARCHAR(30) NULL');
    // 12 — inspektor menerima tugas
    await addColumn('bookings', 'inspector_accepted', 'inspector_accepted TINYINT(1) NOT NULL DEFAULT 0');
    // 13 — order id unik Midtrans (ini sumber error "Unknown column 'midtrans_order_id'")
    await addColumn('bookings', 'midtrans_order_id', 'midtrans_order_id VARCHAR(100) NULL');
    // Revisi: booking berbasis PAKET/KATEGORI (proposal). Data kendaraan (merek, model, tahun, warna)
    // diisi inspektor di tabel inspections; di bookings tinggal plat nomor yang opsional.
    await addColumn('bookings', 'category_id', 'category_id INT NULL');
    await makeNullable('bookings', 'plate_number');

    // 07 — rekomendasi bengkel
    await addColumn('inspections', 'recommended_workshops', 'recommended_workshops TEXT NULL');
    // 14 — konfigurasi kendaraan (checklist adaptif)
    await addColumn('inspections', 'vehicle_config', 'vehicle_config JSON NULL');
    // 15 — kategori Kaki-kaki (revisi dosen: pisah dari Mesin)
    await addColumn('inspections', 'kakikaki_checklist', 'kakikaki_checklist TEXT NULL');
    await addColumn('inspections', 'kakikaki_score', 'kakikaki_score VARCHAR(2) NULL');
    // Identitas kendaraan dipilih inspektor dari master (relasi) — dulu di booking.
    await addColumn('inspections', 'car_brand_id', 'car_brand_id INT NULL');
    await addColumn('inspections', 'car_model_id', 'car_model_id INT NULL');
    await addColumn('inspections', 'car_variant_id', 'car_variant_id INT NULL');
    // Kategori/paket per MODEL (utk harga & validasi #6 kesesuaian paket)
    await addColumn('car_models', 'category_id', 'category_id INT NULL');
    await addColumn('inspections', 'odometer_unit', "odometer_unit VARCHAR(4) NULL DEFAULT 'km'");
    await addColumn('inspections', 'variant', 'variant VARCHAR(100) NULL');

    // Paket inspeksi (booking berbasis paket). Pastikan tabel + kolom price ada.
    await db.execute(
      `CREATE TABLE IF NOT EXISTS vehicle_categories (
         id INT AUTO_INCREMENT PRIMARY KEY,
         name VARCHAR(100) NOT NULL,
         vehicle_type ENUM('mobil','motor') NOT NULL DEFAULT 'mobil',
         price DECIMAL(15,2) NOT NULL DEFAULT 0.00
       )`
    );
    await addColumn('vehicle_categories', 'price', 'price DECIMAL(15,2) NOT NULL DEFAULT 0.00');
    await addColumn('vehicle_categories', 'vehicle_type', "vehicle_type ENUM('mobil','motor') NOT NULL DEFAULT 'mobil'");
    // Seed 10 paket standar HANYA bila tabel masih kosong (tidak menimpa data yang ada)
    const [[vc]] = await db.execute('SELECT COUNT(*) AS n FROM vehicle_categories');
    if (vc.n === 0) {
      await db.execute(
        `INSERT INTO vehicle_categories (name, vehicle_type, price) VALUES
           ('Mobil Kecil / City Car / LCGC','mobil',500000),
           ('Sedan','mobil',750000),
           ('SUV','mobil',800000),
           ('Mobil Besar (MPV/Van)','mobil',1000000),
           ('Mobil Komersial (GranMax, Luxio, dll.)','mobil',1100000),
           ('Mobil Premium (Luxury)','mobil',1500000),
           ('Motor Bebek','motor',200000),
           ('Motor Matic','motor',300000),
           ('Motor Trail','motor',400000),
           ('Motor Sport','motor',500000)`
      );
      console.log('[schema] vehicle_categories di-seed (10 paket).');
    }

    // 11 — penanda reminder chat
    await addColumn('chats', 'reminder_sent', 'reminder_sent TINYINT(1) NOT NULL DEFAULT 0');

    // 06 — status verifikasi admin
    await ensureEnumValue('bookings', 'status', 'pending_review');
    await ensureEnumValue('inspections', 'status', 'pending_review');
    // Inspektor lapor kendala -> perlu dijadwalkan ulang (diputuskan admin)
    await ensureEnumValue('bookings', 'status', 'needs_reschedule');
    // Menandai booking lunas yang dibatalkan dan menunggu pengembalian dana.
    await ensureEnumValue('bookings', 'payment_status', 'refund_pending');
    // Usulan jadwal ulang dari admin yang menunggu persetujuan customer.
    await ensureEnumValue('bookings', 'status', 'reschedule_pending');
    await addColumn('bookings', 'pending_date', 'pending_date DATE NULL');
    await addColumn('bookings', 'pending_time', 'pending_time TIME NULL');
    await addColumn('bookings', 'reschedule_reason', 'reschedule_reason VARCHAR(255) NULL');
    await addColumn('bookings', 'prev_status', 'prev_status VARCHAR(30) NULL');
    // Detail pembayaran Midtrans (dipakai alur refund).
    await addColumn('bookings', 'payment_type', 'payment_type VARCHAR(40) NULL');
    await addColumn('bookings', 'midtrans_transaction_id', 'midtrans_transaction_id VARCHAR(100) NULL');

    // Pengembalian dana untuk booking lunas yang dibatalkan (1 baris per booking).
    await db.execute(
      `CREATE TABLE IF NOT EXISTS refunds (
         id INT AUTO_INCREMENT PRIMARY KEY,
         booking_id INT NOT NULL,
         customer_id INT NOT NULL,
         gross_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
         refund_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
         refund_percent TINYINT NOT NULL DEFAULT 0,
         status ENUM('pending','processing','completed','rejected','not_eligible') NOT NULL DEFAULT 'pending',
         cancel_reason VARCHAR(255) NULL,
         policy_note VARCHAR(255) NULL,
         payment_type VARCHAR(40) NULL,
         bank_name VARCHAR(60) NULL,
         bank_account_number VARCHAR(40) NULL,
         bank_account_name VARCHAR(100) NULL,
         admin_note VARCHAR(255) NULL,
         proof_image VARCHAR(255) NULL,
         processed_by INT NULL,
         processed_at TIMESTAMP NULL DEFAULT NULL,
         created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
         UNIQUE KEY uniq_booking_refund (booking_id)
       )`
    );

    // Daftar id inspektor yang pernah MENOLAK booking ini (dipisah koma),
    // agar admin tidak menugaskan ulang orang yang sama tanpa disadari.
    await addColumn('bookings', 'rejected_by', 'rejected_by VARCHAR(255) NULL');

    // Kota tempat inspektor bertugas. NULL berarti belum ditentukan sehingga
    // inspektor tersebut masih dapat ditugaskan ke kota mana pun (agar data
    // lama tidak langsung terhalang).
    await addColumn('users', 'city_id', 'city_id INT NULL');

    // ── Koordinat kota layanan ────────────────────────────────────────────
    // Dipakai untuk memastikan titik lokasi yang ditandai customer benar-benar
    // berada di kota yang dipilihnya (mencegah kota Bandung tetapi titik di
    // Surabaya). radius_km = batas jarak yang masih dianggap wajar.
    await addColumn('cities', 'latitude', 'latitude DECIMAL(10,7) NULL');
    await addColumn('cities', 'longitude', 'longitude DECIMAL(10,7) NULL');
    await addColumn('cities', 'radius_km', 'radius_km INT NOT NULL DEFAULT 60');
    // Radius ditetapkan sebatas wilayah metropolitan masing-masing kota, BUKAN
    // sekadar angka besar. Acuan jarak dari pusat Surabaya: Waru 11 km,
    // Gresik 16 km, Sidoarjo 21 km, Krian/Bangkalan 26 km (masih satu wilayah
    // layanan) — sedangkan Mojokerto 43 km dan Pasuruan 46 km sudah kota lain.
    // Karena itu 30 km lebih tepat daripada 60 km.
    const KOORDINAT_KOTA = [
      ['Jakarta',    -6.2088,  106.8456, 40], // Jabodetabek lebih luas
      ['Bandung',    -6.9175,  107.6191, 25], // Cimahi 10, Padalarang 18; Sumedang 34 sudah luar
      ['Surabaya',   -7.2575,  112.7521, 30], // Sidoarjo/Gresik masuk; Mojokerto 43 tidak
      ['Semarang',   -6.9667,  110.4167, 30],
      ['Yogyakarta', -7.7956,  110.3695, 30],
      ['Medan',      3.5952,   98.6722,  30],
      ['Makassar',   -5.1477,  119.4327, 30],
    ];
    for (const [nama, lat, lng, rad] of KOORDINAT_KOTA) {
      try {
        // Koordinat: hanya diisi bila masih kosong, agar penyesuaian manual
        // oleh admin tidak tertimpa saat server dijalankan ulang.
        await db.execute(
          'UPDATE cities SET latitude = ?, longitude = ? WHERE name = ? AND latitude IS NULL',
          [lat, lng, nama]
        );
        // Radius: perbaiki bila masih memakai nilai bawaan lama (50/60/70) yang
        // terlalu longgar. Nilai lain dianggap disetel manual dan dibiarkan.
        await db.execute(
          'UPDATE cities SET radius_km = ? WHERE name = ? AND radius_km IN (50, 60, 70)',
          [rad, nama]
        );
      } catch (e) { console.error('[schema] koordinat kota', nama, e.message); }
    }
    await addColumn('bookings', 'issue_reason', 'issue_reason VARCHAR(255) NULL');

    // Rating & ulasan inspektor (1 review per booking)
    await db.execute(
      `CREATE TABLE IF NOT EXISTS inspector_reviews (
         id INT AUTO_INCREMENT PRIMARY KEY,
         booking_id INT NOT NULL,
         inspector_id INT NOT NULL,
         customer_id INT NOT NULL,
         rating TINYINT NOT NULL,
         comment VARCHAR(500) NULL,
         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
         UNIQUE KEY uniq_booking_review (booking_id)
       )`
    );

    // Satu booking hanya boleh punya SATU baris inspeksi. Tanpa UNIQUE, dua
    // permintaan "mulai" yang hampir bersamaan (klik ganda / React StrictMode)
    // membuat dua baris; formulir menyimpan ke satu baris sementara laporan
    // admin/customer bisa membaca baris lainnya yang kosong.
    // Duplikat yang masih KOSONG dihapus otomatis (tidak ada data yang hilang);
    // bila duplikat berisi data, index tidak dipasang dan peringatan dicatat.
    try {
      const [dups] = await db.execute(
        `SELECT booking_id FROM inspections GROUP BY booking_id HAVING COUNT(*) > 1`
      );
      for (const { booking_id } of dups) {
        const [rows] = await db.execute(
          `SELECT id, (exterior_checklist IS NULL AND interior_checklist IS NULL AND engine_checklist IS NULL
                       AND images IS NULL AND vin IS NULL AND overall_score IS NULL
                       AND COALESCE(brand, '') = '' AND COALESCE(notes, '') = '') AS kosong
           FROM inspections WHERE booking_id = ? ORDER BY id`,
          [booking_id]
        );
        const berisi = rows.filter((r) => !Number(r.kosong));
        // Simpan baris berisi (bila ada satu), atau baris pertama bila semuanya kosong.
        const simpan = berisi.length === 1 ? berisi[0].id : (berisi.length === 0 ? rows[0].id : null);
        if (simpan === null) {
          console.warn(`[schema] booking ${booking_id} punya ${berisi.length} inspeksi berisi data — periksa manual.`);
          continue;
        }
        const hapus = rows.filter((r) => r.id !== simpan && Number(r.kosong)).map((r) => r.id);
        for (const id of hapus) {
          await db.execute('DELETE FROM inspections WHERE id = ?', [id]);
          console.log(`[schema] hapus inspeksi duplikat kosong id ${id} (booking ${booking_id})`);
        }
      }
    } catch (e) { console.error('[schema] bersihkan inspeksi duplikat:', e.message); }
    await addUniqueIndex('inspections', 'uniq_booking_inspection', '`booking_id`');

    // Fase 7 — dompet/saldo inspektor + klaim (#34/#35)
    await db.execute(
      `CREATE TABLE IF NOT EXISTS wallet_transactions (
         id INT AUTO_INCREMENT PRIMARY KEY,
         inspector_id INT NOT NULL,
         type ENUM('earning','claim') NOT NULL,
         amount INT NOT NULL DEFAULT 0,
         status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved',
         booking_id INT NULL,
         note VARCHAR(255) NULL,
         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
         updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
         INDEX (inspector_id), INDEX (status)
       )`
    );
    // Cegah fee ganda untuk satu booking pada level database (mis. tombol
    // verifikasi tertekan dua kali bersamaan). type disertakan agar baris
    // 'claim' yang booking_id-nya NULL tidak terpengaruh.
    await addUniqueIndex('wallet_transactions', 'uniq_earning_booking', '`type`, `booking_id`');

    // Pencairan saldo: rekening tujuan milik inspektor (diisi sekali di halaman
    // Saldo) dan jejak transfer per klaim — salinan rekening saat klaim diajukan,
    // bukti transfer, catatan/alasan admin, serta siapa & kapan memprosesnya.
    await addColumn('users', 'bank_name', 'bank_name VARCHAR(60) NULL');
    await addColumn('users', 'bank_account_number', 'bank_account_number VARCHAR(40) NULL');
    await addColumn('users', 'bank_account_name', 'bank_account_name VARCHAR(100) NULL');
    await addColumn('wallet_transactions', 'bank_name', 'bank_name VARCHAR(60) NULL');
    await addColumn('wallet_transactions', 'bank_account_number', 'bank_account_number VARCHAR(40) NULL');
    await addColumn('wallet_transactions', 'bank_account_name', 'bank_account_name VARCHAR(100) NULL');
    await addColumn('wallet_transactions', 'proof_image', 'proof_image VARCHAR(255) NULL');
    await addColumn('wallet_transactions', 'admin_note', 'admin_note VARCHAR(255) NULL');
    await addColumn('wallet_transactions', 'processed_by', 'processed_by INT NULL');
    await addColumn('wallet_transactions', 'processed_at', 'processed_at TIMESTAMP NULL DEFAULT NULL');

    // Persentase fee inspektor dari harga paket (bisa diubah admin di halaman
    // Klaim & Fee). Tidak menimpa nilai yang sudah diatur admin.
    await db.execute(
      `INSERT INTO app_settings (setting_key, setting_value) VALUES
         ('fee_percent_mobil','70'), ('fee_percent_motor','70'), ('sandbox_mode','0')
       ON DUPLICATE KEY UPDATE setting_key = setting_key`
    );

    // Batas waktu pengisian laporan inspeksi 24 jam (lihat utils/batasInspeksi.js).
    // TIMESTAMP (bukan DATETIME) agar tetap benar bila zona waktu server diubah.
    await addColumn('inspections', 'deadline_at', 'deadline_at TIMESTAMP NULL DEFAULT NULL');
    await addColumn('inspections', 'deadline_reminded', 'deadline_reminded TINYINT(1) NOT NULL DEFAULT 0');
    await addColumn('inspections', 'late_notified', 'late_notified TINYINT(1) NOT NULL DEFAULT 0');
    await addColumn('inspections', 'submitted_late', 'submitted_late TINYINT(1) NOT NULL DEFAULT 0');
    // Inspeksi yang sudah berjalan sebelum fitur ini ada diberi 24 jam sejak server
    // diperbarui (bukan sejak dimulai), supaya tidak langsung dianggap terlambat.
    const [isiBatas] = await db.execute(
      `UPDATE inspections SET deadline_at = ${SQL_BATAS_BARU}
        WHERE status = 'in_progress' AND deadline_at IS NULL`
    );
    if (isiBatas.affectedRows) console.log(`[schema] batas 24 jam diisi untuk ${isiBatas.affectedRows} inspeksi berjalan.`);

    // Waktu pembayaran lunas, dipakai halaman Pembukuan. Data lama diisi dari
    // waktu notifikasi pembayaran ke admin (dibuat tepat saat pembayaran diterima),
    // atau waktu booking dibuat bila notifikasinya tidak ada.
    await addColumn('bookings', 'paid_at', 'paid_at DATETIME NULL DEFAULT NULL');
    await db.execute(
      `UPDATE bookings b SET b.paid_at = COALESCE(
         (SELECT MIN(n.created_at) FROM notifications n WHERE n.booking_id = b.id AND n.type = 'payment'),
         b.created_at)
        WHERE b.paid_at IS NULL
          AND (b.payment_status IN ('paid', 'refund_pending') OR EXISTS (SELECT 1 FROM refunds r WHERE r.booking_id = b.id))`
    );

    // Verifikasi dua langkah: tiap pengguna bisa menyalakan/mematikan di halaman Profil.
    // Bawaan 1 (aktif) untuk akun lama maupun baru.
    await addColumn('users', 'two_factor_enabled', 'two_factor_enabled TINYINT(1) NOT NULL DEFAULT 1');
    // Akun penguji: satu-satunya yang mendapat kelonggaran mode sandbox (utils/sandbox.js)
    await addColumn('users', 'is_tester', 'is_tester TINYINT(1) NOT NULL DEFAULT 0');

    // Verifikasi dua langkah & kode konfirmasi lewat email (utils/kodeEmail.js).
    // Kode asli tidak disimpan, hanya hash SHA-256-nya.
    await db.execute(
      `CREATE TABLE IF NOT EXISTS verification_codes (
         id INT AUTO_INCREMENT PRIMARY KEY,
         user_id INT NOT NULL,
         purpose VARCHAR(20) NOT NULL,
         challenge CHAR(64) NOT NULL,
         code_hash CHAR(64) NOT NULL,
         payload_hash CHAR(64) NULL,
         attempts TINYINT NOT NULL DEFAULT 0,
         expires_at DATETIME NOT NULL,
         used_at DATETIME NULL,
         created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
         UNIQUE KEY uniq_challenge (challenge),
         INDEX idx_user_purpose (user_id, purpose),
         CONSTRAINT fk_verification_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       )`
    );
    // Perangkat yang dipilih "ingat 30 hari" setelah lolos verifikasi dua langkah.
    await db.execute(
      `CREATE TABLE IF NOT EXISTS trusted_devices (
         id INT AUTO_INCREMENT PRIMARY KEY,
         user_id INT NOT NULL,
         token_hash CHAR(64) NOT NULL,
         device_label VARCHAR(150) NULL,
         ip_address VARCHAR(45) NULL,
         expires_at DATETIME NOT NULL,
         last_used_at DATETIME NULL,
         created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
         UNIQUE KEY uniq_token (token_hash),
         INDEX idx_user (user_id),
         CONSTRAINT fk_trusted_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       )`
    );

    // Notifikasi push browser (Web Push): satu baris per browser/perangkat yang mengizinkan.
    await db.execute(
      `CREATE TABLE IF NOT EXISTS push_subscriptions (
         id INT AUTO_INCREMENT PRIMARY KEY,
         user_id INT NOT NULL,
         endpoint TEXT NOT NULL,
         endpoint_hash CHAR(64) NOT NULL,
         p256dh VARCHAR(255) NOT NULL,
         auth VARCHAR(255) NOT NULL,
         user_agent VARCHAR(255) NULL,
         created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
         last_used_at DATETIME NULL,
         UNIQUE KEY uniq_endpoint (endpoint_hash),
         INDEX idx_user (user_id),
         CONSTRAINT fk_push_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       )`
    );
    // Penanda notifikasi / pesan chat yang sudah dikirim sebagai push (utils/pushScheduler.js)
    await addColumn('notifications', 'pushed_at', 'pushed_at DATETIME NULL DEFAULT NULL');
    await addColumn('chats', 'pushed_at', 'pushed_at DATETIME NULL DEFAULT NULL');

    // Bengkel dari Google Maps: hanya place ID yang disimpan (ketentuan Google);
    // nama, alamat, telepon, dan rating diambil langsung saat ditampilkan.
    await addColumn('workshops', 'place_id', 'place_id VARCHAR(255) NULL DEFAULT NULL');
    await addUniqueIndex('workshops', 'uniq_workshop_place', 'place_id');

    // Penilaian kesesuaian harga (utils/rekomendasiHarga.js):
    //  - price_references: master harga pasar per model & rentang tahun (dikelola admin)
    //  - bookings.asking_price: harga yang ditawarkan penjual (diisi customer, opsional)
    //  - inspections.price_reco_*: cuplikan rekomendasi saat laporan dikirim inspektor
    await db.execute(
      `CREATE TABLE IF NOT EXISTS price_references (
         id INT AUTO_INCREMENT PRIMARY KEY,
         car_model_id INT NOT NULL,
         year_from SMALLINT NOT NULL,
         year_to SMALLINT NOT NULL,
         price_min DECIMAL(15,2) NOT NULL,
         price_max DECIMAL(15,2) NOT NULL,
         determinants TEXT NULL,
         source VARCHAR(255) NULL,
         created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
         updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
         INDEX idx_model_tahun (car_model_id, year_from, year_to),
         CONSTRAINT fk_price_model FOREIGN KEY (car_model_id) REFERENCES car_models(id) ON DELETE CASCADE
       )`
    );
    await addColumn('bookings', 'asking_price', 'asking_price DECIMAL(15,2) NULL DEFAULT NULL');
    await addColumn('inspections', 'price_reco_min', 'price_reco_min DECIMAL(15,2) NULL DEFAULT NULL');
    await addColumn('inspections', 'price_reco_max', 'price_reco_max DECIMAL(15,2) NULL DEFAULT NULL');
    await addColumn('inspections', 'price_reco_detail', 'price_reco_detail LONGTEXT NULL');

    console.log('[schema] ensureSchema selesai.');
  } catch (e) {
    console.error('[schema] ensureSchema gagal:', e.message);
  }
}

module.exports = ensureSchema;
