// Kota layanan tanpa inspektor aktif otomatis dinonaktifkan, supaya customer tidak
// bisa memesan inspeksi di kota yang tidak punya petugas. Dipanggil saat daftar kota
// dimuat dan setiap kali data inspektor berubah (pindah kota, dinonaktifkan, dihapus).
// Mengaktifkan kembali tetap dilakukan admin lewat menu Manajemen Kota.
const db = require('../config/db');

const SQL_ADA_INSPEKTOR = `EXISTS (SELECT 1 FROM users u
  WHERE u.role = 'inspector' AND u.is_active = 1 AND u.city_id = c.id)`;

async function nonaktifkanKotaTanpaInspektor() {
  try {
    const [r] = await db.execute(`UPDATE cities c SET c.is_active = 0 WHERE c.is_active = 1 AND NOT ${SQL_ADA_INSPEKTOR}`);
    if (r.affectedRows) console.log(`[kota] ${r.affectedRows} kota dinonaktifkan otomatis: tidak ada inspektor aktif.`);
    return r.affectedRows || 0;
  } catch (e) {
    console.error('[kota] nonaktifkanKotaTanpaInspektor:', e.message);
    return 0;
  }
}

async function kotaPunyaInspektor(cityId) {
  const [[r]] = await db.execute(`SELECT ${SQL_ADA_INSPEKTOR} AS ada FROM cities c WHERE c.id = ?`, [cityId]);
  return Boolean(r && Number(r.ada));
}

module.exports = { nonaktifkanKotaTanpaInspektor, kotaPunyaInspektor };
