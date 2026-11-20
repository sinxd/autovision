// Sesuaikan nama kota layanan yang sudah ada dengan nama resmi Kemendagri
// (mis. "Surabaya" -> "Kota Surabaya", "Sidoarjo" -> "Kabupaten Sidoarjo"),
// beserta nama provinsinya (mis. "DKI Jakarta" -> "Daerah Khusus Ibukota Jakarta").
//
// Pemakaian (dari folder backend):
//   node scripts/sesuaikanNamaKota.js            -> hanya menampilkan rencana perubahan
//   node scripts/sesuaikanNamaKota.js --jalankan -> menyimpan perubahan
//
// Yang diubah hanya kolom name dan province. id kota tidak berubah, jadi booking,
// inspektor, dan bengkel yang memakai kota tersebut tetap terhubung.
// Kota yang tidak punya padanan tunggal (mis. "Jakarta" = 5 kota administrasi)
// tidak diubah; sesuaikan manual lewat menu Manajemen Kota.
const db = require('../config/db');
const { PROVINSI, cariProvinsi, rapikan } = require('../utils/wilayah');

// Nama provinsi lama yang tidak sama persis dengan nama resmi.
const ALIAS_PROVINSI = {
  'dki jakarta': 'Daerah Khusus Ibukota Jakarta',
  'jakarta': 'Daerah Khusus Ibukota Jakarta',
  'di yogyakarta': 'Daerah Istimewa Yogyakarta',
  'diy': 'Daerah Istimewa Yogyakarta',
  'yogyakarta': 'Daerah Istimewa Yogyakarta',
  'babel': 'Kepulauan Bangka Belitung',
  'bangka belitung': 'Kepulauan Bangka Belitung',
  'ntb': 'Nusa Tenggara Barat',
  'ntt': 'Nusa Tenggara Timur',
};

const tanpaAwalan = (nama) => rapikan(nama).replace(/^(kota administrasi|kabupaten administrasi|kota|kabupaten|kab\.?)\s+/, '');

function cariPadanan(nama, provinsiLama) {
  const sudahResmi = PROVINSI.flatMap((p) => p.kota.filter((k) => rapikan(k.nama) === rapikan(nama)).map((k) => ({ p, k })));
  if (sudahResmi.length === 1) return { hasil: sudahResmi[0] };

  const prov = cariProvinsi(ALIAS_PROVINSI[rapikan(provinsiLama)] || provinsiLama);
  const cakupan = prov ? [prov] : PROVINSI;
  const calon = cakupan.flatMap((p) => p.kota.filter((k) => tanpaAwalan(k.nama) === tanpaAwalan(nama)).map((k) => ({ p, k })));
  if (calon.length === 1) return { hasil: calon[0] };
  if (calon.length > 1) {
    // Nama kembar (Kota X dan Kabupaten X): yang dimaksud layanan kota umumnya "Kota X".
    const kota = calon.filter((c) => /^kota\s/i.test(c.k.nama));
    if (kota.length === 1) return { hasil: kota[0], catatan: `juga ada ${calon.filter((c) => c !== kota[0]).map((c) => c.k.nama).join(', ')}` };
  }
  if (calon.length) return { catatan: `lebih dari satu padanan: ${calon.map((c) => c.k.nama).join(', ')}` };
  return { catatan: prov
    ? `tidak ada kabupaten/kota bernama itu di ${prov.nama}; pilih padanannya lewat menu Manajemen Kota`
    : 'tidak ada di daftar resmi; pilih padanannya lewat menu Manajemen Kota' };
}

(async () => {
  const jalankan = process.argv.includes('--jalankan');
  try {
    const [rows] = await db.execute('SELECT id, name, province FROM cities ORDER BY id');
    let ubah = 0;
    for (const r of rows) {
      const { hasil, catatan } = cariPadanan(r.name, r.province);
      if (!hasil) {
        console.log(`[DIBIARKAN] #${r.id} ${r.name} (${r.province}) -> ${catatan}`);
        continue;
      }
      const baru = { name: hasil.k.nama, province: hasil.p.nama };
      if (baru.name === r.name && baru.province === r.province) {
        console.log(`[SUDAH SESUAI] #${r.id} ${r.name} (${r.province})`);
        continue;
      }
      console.log(`[UBAH] #${r.id} ${r.name} (${r.province}) -> ${baru.name} (${baru.province})${catatan ? `  * ${catatan}` : ''}`);
      ubah += 1;
      if (jalankan) await db.execute('UPDATE cities SET name = ?, province = ? WHERE id = ?', [baru.name, baru.province, r.id]);
    }
    console.log(jalankan
      ? `\nSelesai: ${ubah} kota diubah.`
      : `\n${ubah} kota akan diubah. Belum ada yang disimpan; jalankan dengan --jalankan untuk menyimpan.`);
    process.exit(0);
  } catch (e) {
    console.error('Gagal:', e.message);
    process.exit(1);
  }
})();
