// Daftar resmi provinsi dan kabupaten/kota di Indonesia (Kepmendagri No 300.2.2-2138 Tahun 2025).
// Dipakai untuk memastikan kota layanan yang ditambahkan admin benar-benar ada,
// bukan teks bebas. Sumber data: github.com/cahyadsn/wilayah (lisensi MIT).
const path = require('path');
const { provinsi: PROVINSI } = require(path.join(__dirname, '..', 'data', 'wilayah.json'));

const rapikan = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Cari provinsi berdasarkan nama resmi (tidak peka huruf besar/kecil). */
function cariProvinsi(nama) {
  return PROVINSI.find((p) => rapikan(p.nama) === rapikan(nama)) || null;
}

/** Cari kabupaten/kota di provinsi tertentu. Mengembalikan { provinsi, kota } atau null. */
function cariKota(namaProvinsi, namaKota) {
  const p = cariProvinsi(namaProvinsi);
  if (!p) return null;
  const k = p.kota.find((x) => rapikan(x.nama) === rapikan(namaKota));
  return k ? { provinsi: p, kota: k } : null;
}

module.exports = { PROVINSI, cariProvinsi, cariKota, rapikan };
