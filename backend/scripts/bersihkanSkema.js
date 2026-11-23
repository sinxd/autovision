// Membersihkan struktur database dari tabel & kolom yang sudah tidak dipakai (23 Nov 2026).
//
// DIHAPUS
//   Tabel  car_colors              warna per merek; warna kini diketik inspektor sesuai STNK
//   Tabel  car_years               tahun per varian; tahun kini diketik inspektor
//   Kolom  bookings.car_brand_id, car_model_id, car_variant_id, car_year, car_color
//                                  form booking hanya memilih paket; data kendaraan ada di inspections
//   Kolom  car_variants.base_price harga dasar untuk estimasi otomatis yang tidak pernah dipakai
//   Kolom  inspections.body_type, inspections.inspection_date   tidak pernah diisi form
//
// Pemakaian (dari folder backend, SETELAH kode terbaru di-deploy):
//   node scripts/bersihkanSkema.js             -> hanya menampilkan rencana
//   node scripts/bersihkanSkema.js --jalankan  -> menjalankan (TIDAK BISA DIBATALKAN; cadangkan database dulu)
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const JALANKAN = process.argv.includes('--jalankan');
const TABEL = ['car_colors', 'car_years'];
const KOLOM = {
  bookings: ['car_brand_id', 'car_model_id', 'car_variant_id', 'car_year', 'car_color'],
  car_variants: ['base_price'],
  inspections: ['body_type', 'inspection_date'],
};

(async () => {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER,
    password: process.env.DB_PASS, database: process.env.DB_NAME,
  });
  console.log(`Database: ${process.env.DB_NAME}  |  mode: ${JALANKAN ? 'MENJALANKAN' : 'uji (tidak ada yang diubah)'}\n`);

  const [adaTabel] = await db.query(
    'SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()');
  const semuaTabel = new Set(adaTabel.map((r) => r.t));
  const [adaKolom] = await db.query(
    'SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()');
  const kolomAda = (t, c) => adaKolom.some((r) => r.t === t && r.c === c);

  // Rencana
  const rencanaTabel = TABEL.filter((t) => semuaTabel.has(t));
  console.log('TABEL YANG DIHAPUS');
  for (const t of TABEL) {
    if (!semuaTabel.has(t)) { console.log(`  ${t.padEnd(14)} sudah tidak ada`); continue; }
    const [[r]] = await db.query(`SELECT COUNT(*) AS n FROM \`${t}\``);
    console.log(`  ${t.padEnd(14)} ${r.n} baris`);
  }
  console.log('\nKOLOM YANG DIHAPUS');
  const rencanaKolom = {};
  for (const [t, cols] of Object.entries(KOLOM)) {
    for (const c of cols) {
      if (!kolomAda(t, c)) { console.log(`  ${`${t}.${c}`.padEnd(30)} sudah tidak ada`); continue; }
      const [[r]] = await db.query(`SELECT COUNT(*) AS n FROM \`${t}\` WHERE \`${c}\` IS NOT NULL`);
      console.log(`  ${`${t}.${c}`.padEnd(30)} ${r.n} baris berisi`);
      (rencanaKolom[t] = rencanaKolom[t] || []).push(c);
    }
  }

  // Foreign key yang memakai kolom tersebut harus dilepas lebih dulu.
  const [fk] = await db.query(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c, CONSTRAINT_NAME AS nama
       FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL`);
  const fkDilepas = fk.filter((k) => (rencanaKolom[k.t] || []).includes(k.c));
  if (fkDilepas.length) {
    console.log('\nFOREIGN KEY YANG DILEPAS');
    fkDilepas.forEach((k) => console.log(`  ${k.t}.${k.c}  (${k.nama})`));
  }

  if (!rencanaTabel.length && !Object.keys(rencanaKolom).length) {
    console.log('\nTidak ada yang perlu dibersihkan.');
    await db.end();
    return;
  }
  if (!JALANKAN) {
    console.log('\nBelum ada yang diubah. Jalankan ulang dengan --jalankan untuk membersihkan.');
    await db.end();
    return;
  }

  try {
    for (const k of fkDilepas) {
      await db.query(`ALTER TABLE \`${k.t}\` DROP FOREIGN KEY \`${k.nama}\``);
    }
    for (const [t, cols] of Object.entries(rencanaKolom)) {
      await db.query(`ALTER TABLE \`${t}\` ${cols.map((c) => `DROP COLUMN \`${c}\``).join(', ')}`);
      console.log(`\n${t}: ${cols.join(', ')} dihapus`);
    }
    for (const t of rencanaTabel) {
      await db.query(`DROP TABLE \`${t}\``);
      console.log(`Tabel ${t} dihapus`);
    }
    console.log('\nSelesai.');
  } catch (e) {
    console.error('\nGagal:', e.message);
    console.error('Perubahan sebelum langkah yang gagal sudah tersimpan. Kirim pesan ini ke pengembang.');
    process.exitCode = 1;
  }
  await db.end();
})().catch((e) => {
  console.error('Gagal:', e.message);
  process.exit(1);
});
