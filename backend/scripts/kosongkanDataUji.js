// Mengosongkan data uji coba sebelum tahap pengetesan dengan data asli (22 Nov 2026).
//
// DIHAPUS : semua booking, inspeksi, pembayaran & refund, saldo & pencairan, ulasan,
//           chat, notifikasi, log aktivitas, pesan masuk, token reset password,
//           serta SEMUA akun customer dan inspektor.
// TETAP   : akun admin; data master (merek/model/varian/tahun/warna kendaraan, paket &
//           harga, kota, bengkel); pengaturan (gambar diagram bodi, fee, mode sandbox).
// UPLOADS : file di folder uploads yang tidak lagi dipakai data mana pun ikut dihapus
//           (gambar diagram bodi dan foto profil admin tetap).
//
// Pemakaian (dari folder backend):
//   node scripts/kosongkanDataUji.js             -> hanya menampilkan apa yang akan dihapus
//   node scripts/kosongkanDataUji.js --jalankan  -> menghapus (TIDAK BISA DIBATALKAN;
//                                                   buat cadangan database & uploads dulu)
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const JALANKAN = process.argv.includes('--jalankan');
const UPLOADS = path.join(__dirname, '..', 'uploads');

// Dikosongkan seluruhnya (urutan: tabel anak dulu).
const TABEL_TRANSAKSI = [
  'notifications', 'chats', 'activity_logs', 'password_resets', 'contact_messages',
  'inspector_reviews', 'wallet_transactions', 'refunds', 'inspections', 'bookings',
];
// Tidak disentuh.
const TABEL_MASTER = [
  'app_settings', 'car_brands', 'car_models', 'car_variants', 'car_years', 'car_colors',
  'vehicle_categories', 'cities', 'workshops',
];

const ukuran = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);

// Semua file di folder uploads (termasuk subfolder), path relatif terhadap uploads.
function daftarFile(dir, awal = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const rel = path.join(awal, e.name);
    if (e.isDirectory()) return daftarFile(path.join(dir, e.name), rel);
    return e.name.startsWith('.') ? [] : [rel]; // .gitkeep dsb. dibiarkan
  });
}

(async () => {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER,
    password: process.env.DB_PASS, database: process.env.DB_NAME,
  });
  console.log(`Database: ${process.env.DB_NAME}  |  mode: ${JALANKAN ? 'MENGHAPUS' : 'uji (tidak ada yang dihapus)'}\n`);

  // 1. Pastikan tidak ada tabel yang belum dikenal (supaya tidak ada data tertinggal/terhapus tanpa sengaja).
  const [tabel] = await db.query('SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()');
  const semua = tabel.map((r) => r.t);
  const asing = semua.filter((t) => ![...TABEL_TRANSAKSI, ...TABEL_MASTER, 'users'].includes(t));
  if (asing.length) {
    console.log(`Berhenti: ada tabel yang belum dikenal skrip ini: ${asing.join(', ')}`);
    console.log('Kirim daftar ini ke pengembang sebelum melanjutkan.');
    process.exit(1);
  }
  const transaksi = TABEL_TRANSAKSI.filter((t) => semua.includes(t));

  // 2. Rencana penghapusan data
  console.log('DATA YANG DIHAPUS');
  for (const t of transaksi) {
    const [[r]] = await db.query(`SELECT COUNT(*) AS n FROM \`${t}\``);
    console.log(`  ${t.padEnd(22)} ${r.n} baris`);
  }
  const [peran] = await db.query('SELECT role, COUNT(*) AS n FROM users GROUP BY role');
  for (const r of peran.filter((x) => x.role !== 'admin')) console.log(`  users (${r.role})`.padEnd(25) + `${r.n} akun`);
  const [admin] = await db.query("SELECT id, name, email FROM users WHERE role = 'admin'");
  if (admin.length === 0) {
    console.log('\nBerhenti: tidak ada akun admin. Skrip ini menyisakan akun admin, jadi perlu minimal satu.');
    process.exit(1);
  }
  console.log('\nAKUN YANG TETAP');
  admin.forEach((a) => console.log(`  admin #${a.id} ${a.name} <${a.email}>`));

  // 3. File uploads yang tidak dipakai lagi: dicek terhadap isi data yang TERSISA
  //    (tabel master + akun admin). Nama file yang masih muncul di data mana pun dipertahankan.
  const potongan = [];
  for (const t of TABEL_MASTER.filter((x) => semua.includes(x))) {
    const [rows] = await db.query(`SELECT * FROM \`${t}\``);
    potongan.push(JSON.stringify(rows));
  }
  const [rowsAdmin] = await db.query("SELECT * FROM users WHERE role = 'admin'");
  potongan.push(JSON.stringify(rowsAdmin));
  const dataTersisa = potongan.join('\n');
  const file = daftarFile(UPLOADS);
  const dipakai = file.filter((f) => dataTersisa.includes(path.basename(f)));
  const buang = file.filter((f) => !dataTersisa.includes(path.basename(f)));
  const besar = buang.reduce((s, f) => s + fs.statSync(path.join(UPLOADS, f)).size, 0);
  console.log(`\nFILE UPLOADS (${UPLOADS})`);
  console.log(`  tetap   : ${dipakai.length} file (diagram bodi, foto profil admin, dll.)`);
  console.log(`  dihapus : ${buang.length} file (${ukuran(besar)})`);

  if (!JALANKAN) {
    console.log('\nBelum ada yang dihapus. Jalankan ulang dengan --jalankan untuk menghapus.');
    await db.end();
    return;
  }

  // 4. Hapus data dalam satu transaksi.
  await db.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    await db.beginTransaction();
    for (const t of transaksi) await db.query(`DELETE FROM \`${t}\``);
    await db.query("DELETE FROM users WHERE role <> 'admin'");
    await db.commit();
  } catch (e) {
    await db.rollback();
    console.error('\nGagal, semua perubahan dibatalkan:', e.message);
    process.exit(1);
  } finally {
    await db.query('SET FOREIGN_KEY_CHECKS = 1');
  }
  // Nomor id mulai lagi dari awal (users melanjutkan setelah id admin terakhir).
  for (const t of [...transaksi, 'users']) await db.query(`ALTER TABLE \`${t}\` AUTO_INCREMENT = 1`);
  console.log('\nData uji sudah dihapus.');

  // 5. Hapus file yang tidak dipakai.
  let gagal = 0;
  for (const f of buang) {
    try { fs.unlinkSync(path.join(UPLOADS, f)); } catch { gagal += 1; }
  }
  console.log(`File uploads dihapus: ${buang.length - gagal}${gagal ? ` (gagal ${gagal})` : ''}.`);
  console.log('\nSelesai. Kota tanpa inspektor akan otomatis nonaktif sampai inspektor baru ditambahkan.');
  await db.end();
})().catch((e) => {
  console.error('Gagal:', e.message);
  process.exit(1);
});
