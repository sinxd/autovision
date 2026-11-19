// Nomor booking dan nomor inspeksi yang bermakna:
//   <AWALAN>-<JENIS>-<TAHUN>-<URUTAN>
//   BK-MBL-26-0001  = booking mobil ke-1 pada tahun 2026
//   INS-MTR-26-0012 = inspeksi motor ke-12 pada tahun 2026
// JENIS: MBL = mobil, MTR = motor. TAHUN: dua digit terakhir tahun (WIB).
// URUTAN dihitung per jenis kendaraan per tahun dan kembali ke 0001 setiap awal tahun.
// Karena jenis & tahun ikut dalam nomor, dua permintaan yang mendapat urutan sama pasti
// menghasilkan nomor yang sama persis, sehingga ditolak kolom UNIQUE lalu dihitung ulang.
const db = require('../config/db');

const kodeJenis = (vehicleType) => (vehicleType === 'motor' ? 'MTR' : 'MBL');

const tahunDuaDigit = (tanggal = new Date()) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: '2-digit' }).format(tanggal);

const susunNomor = (awalan, vehicleType, yy, urut) =>
  `${awalan}-${kodeJenis(vehicleType)}-${yy}-${String(urut).padStart(4, '0')}`;

// Urutan terakhir yang sudah dipakai untuk jenis kendaraan & tahun yy. Nama tabel & kolom
// berasal dari kode program sendiri (bukan dari input pengguna), sehingga aman disisipkan ke query.
async function urutanTerakhir(awalan, tabel, kolom, vehicleType, yy, conn = db) {
  const [[baris]] = await conn.query(
    `SELECT MAX(CAST(SUBSTRING_INDEX(${kolom}, '-', -1) AS UNSIGNED)) AS terakhir
       FROM ${tabel} WHERE ${kolom} LIKE ?`,
    [`${awalan}-${kodeJenis(vehicleType)}-${yy}-%`]
  );
  return Number(baris.terakhir || 0);
}

// Membuat nomor baru lalu menjalankan simpan(nomor). Bila dua permintaan bersamaan
// mendapat nomor yang sama, kolom UNIQUE menolak salah satunya (ER_DUP_ENTRY) dan
// nomor dihitung ulang, maksimal 5 kali.
async function simpanDenganNomorBaru(awalan, tabel, kolom, vehicleType, simpan) {
  for (let percobaan = 0; percobaan < 5; percobaan++) {
    const yy = tahunDuaDigit();
    const nomor = susunNomor(awalan, vehicleType, yy, (await urutanTerakhir(awalan, tabel, kolom, vehicleType, yy)) + 1);
    try {
      return await simpan(nomor);
    } catch (e) {
      const nomorBentrok = e && e.code === 'ER_DUP_ENTRY' && String(e.sqlMessage || e.message).includes(`'${nomor}'`);
      if (!nomorBentrok) throw e;
    }
  }
  throw new Error(`Gagal membuat ${kolom} yang unik`);
}

module.exports = { kodeJenis, tahunDuaDigit, susunNomor, urutanTerakhir, simpanDenganNomorBaru };
