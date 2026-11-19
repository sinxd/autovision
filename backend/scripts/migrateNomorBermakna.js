// Ubah nomor booking & nomor inspeksi lama (BK-1763..., INS-1763...) ke format bermakna
// BK-MBL-26-0001 / INS-MTR-26-0001 (lihat utils/nomorUrut.js).
// Urutan diberikan menurut waktu dibuat (created_at), per jenis kendaraan per tahun.
//
// Pemakaian (dari folder backend):
//   node scripts/migrateNomorBermakna.js            -> hanya menampilkan rencana perubahan
//   node scripts/migrateNomorBermakna.js --jalankan -> menyimpan perubahan
//
// Jalankan sekali, sebaiknya sebelum ada booking baru dengan format baru, supaya urutan
// nomor tetap sesuai urutan waktu. Pembayaran lama tetap cocok karena notifikasi Midtrans
// dicari lewat kolom midtrans_order_id.
const db = require('../config/db');
const { susunNomor, urutanTerakhir } = require('../utils/nomorUrut');

const POLA_BARU = /^(BK|INS)-(MBL|MTR)-\d{2}-\d{4,}$/;

async function ubah(conn, awalan, tabel, kolom, jalankan) {
  const [rows] = await conn.query(
    `SELECT id, ${kolom} AS nomor, vehicle_type, created_at FROM ${tabel} ORDER BY created_at, id`
  );
  const urut = {};
  const rencana = [];
  for (const r of rows) {
    if (POLA_BARU.test(r.nomor || '')) continue; // sudah format baru
    // created_at berupa teks 'YYYY-MM-DD HH:MM:SS' (WIB, dateStrings) -> ambil 2 digit tahun
    const yy = r.created_at ? String(r.created_at).slice(2, 4) : String(new Date().getFullYear()).slice(2);
    const kunci = `${r.vehicle_type === 'motor' ? 'motor' : 'mobil'}-${yy}`;
    if (urut[kunci] === undefined) urut[kunci] = await urutanTerakhir(awalan, tabel, kolom, r.vehicle_type, yy, conn);
    urut[kunci] += 1;
    rencana.push([r.id, r.nomor, susunNomor(awalan, r.vehicle_type, yy, urut[kunci])]);
  }
  for (const [id, lama, baru] of rencana) {
    console.log(`${tabel} #${id}: ${lama} -> ${baru}`);
    if (jalankan) await conn.query(`UPDATE ${tabel} SET ${kolom} = ? WHERE id = ?`, [baru, id]);
  }
  return rencana.length;
}

(async () => {
  const jalankan = process.argv.includes('--jalankan');
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const nBooking = await ubah(conn, 'BK', 'bookings', 'booking_number', jalankan);
    const nInspeksi = await ubah(conn, 'INS', 'inspections', 'inspection_number', jalankan);
    if (jalankan) {
      await conn.commit();
      console.log(`Selesai: ${nBooking} nomor booking dan ${nInspeksi} nomor inspeksi diperbarui.`);
    } else {
      await conn.rollback();
      console.log(`Rencana: ${nBooking} nomor booking dan ${nInspeksi} nomor inspeksi akan diubah.`);
      console.log('Belum ada yang disimpan. Jalankan ulang dengan --jalankan untuk menyimpan.');
    }
  } catch (e) {
    await conn.rollback();
    console.error('Migrasi dibatalkan:', e.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    process.exit();
  }
})();
