// Menambah data master MOTOR: merek, model, dan varian (24 Nov 2026).
// Termasuk model lama yang masih banyak dijual bekas (RX-King, Jupiter Z, Tiger, dll.).
//
// Aman diulang: data yang sudah ada TIDAK diubah dan tidak dibuat ganda.
//   - Merek dicocokkan dari nama (tanpa membedakan huruf besar/spasi/tanda baca) + jenis 'motor'.
//   - Model dicocokkan dari nama di dalam mereknya (mis. "WR155R" = "WR 155 R").
//   - Varian hanya ditambahkan pada model yang baru dibuat atau yang belum punya varian,
//     agar varian yang sudah diatur admin tidak tercampur.
// Kategori (Bebek/Matic/Trail/Sport) dicari dari tabel vehicle_categories berdasarkan nama.
//
// Pemakaian (dari folder backend):
//   node scripts/tambahDataMotor.js             -> hanya menampilkan rencana
//   node scripts/tambahDataMotor.js --jalankan  -> menyimpan ke database
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const JALANKAN = process.argv.includes('--jalankan');
const B = 'bebek', M = 'matic', T = 'trail', S = 'sport';

// [nama model, kategori, varian]  (varian kosong -> "Standard")
const DATA = {
  Honda: { harga: 150000, model: [
    ['Vario 110', M, ['CW', 'Techno', 'eSP']],
    ['Vario 150', M, ['Standard', 'Exclusive']],
    ['Spacy', M, ['Karburator', 'Helm-In FI']],
    ['PCX 150', M, ['CBS', 'ABS']],
    ['ADV 150', M, ['CBS', 'ABS']],
    ['Forza 250', M],
    ['EM1 e:', M, ['Standard', 'Plus']],
    ['ICON e:', M],
    ['CUV e:', M],
    ['Supra X', B],
    ['Supra Fit', B],
    ['Supra GTR 150', B, ['Sporty', 'Exclusive']],
    ['Revo', B, ['Absolute', 'Fit', 'X']],
    ['Blade', B, ['110', '125 FI']],
    ['Karisma', B],
    ['Kirana', B],
    ['Legenda', B],
    ['Astrea Grand', B],
    ['Astrea Prima', B],
    ['CS1', B],
    ['Sonic 150R', B],
    ['Super Cub C125', B],
    ['Win 100', S],
    ['GL Max', S],
    ['GL Pro', S, ['Standard', 'Neotech']],
    ['Mega Pro', S, ['Karburator', 'FI']],
    ['Tiger', S, ['2000', 'Revolution']],
    ['CB150 Verza', S, ['Spoke', 'Cast Wheel']],
    ['CBR250R', S, ['Standard', 'ABS']],
    ['CBR250RR', S, ['Standard', 'ABS', 'SP', 'SP Quick Shifter']],
    ['CB650R', S],
    ['CBR650R', S],
    ['CBR1000RR-R Fireblade', S, ['Standard', 'SP']],
    ['Rebel 500', S],
    ['Monkey', S],
    ['CB150X', T],
    ['CRF250L', T],
    ['CRF250 Rally', T],
    ['CB500X', T],
  ] },
  Yamaha: { harga: 150000, model: [
    ['Mio Sporty', M],
    ['Mio Smile', M],
    ['Mio Soul', M, ['Karburator', 'FI']],
    ['Mio Soul GT', M],
    ['Mio J', M],
    ['Mio GT', M],
    ['Mio Z', M],
    ['Mio S', M],
    ['Nouvo Z', M],
    ['Xeon', M, ['125', 'RC', 'GT125']],
    ['X-Ride', M, ['115', '125']],
    ['Fino', M, ['115', '125']],
    ['Aerox 125', M],
    ['Lexi LX 155', M],
    ['TMAX', M],
    ['Jupiter Z', B],
    ['Jupiter Z1', B],
    ['Jupiter MX 135', B],
    ['MX King 150', B],
    ['Vega', B, ['R', 'ZR', 'Force']],
    ['F1ZR', B],
    ['Crypton', B],
    ['Alfa', B],
    ['RX-King', S],
    ['RX-Z', S],
    ['Vixion', S, ['Standard', 'Advance', 'R']],
    ['Byson', S, ['Karburator', 'FI']],
    ['Scorpio Z', S],
    ['Xabre', S],
    ['R25', S, ['Standard', 'ABS']],
    ['R3', S],
    ['MT-25', S],
    ['MT-03', S],
  ] },
  Kawasaki: { harga: 200000, model: [
    ['Kaze', B, ['R', 'ZX 130']],
    ['Blitz', B],
    ['Athlete', B],
    ['Edge', B],
    ['KRR 150', S],
    ['Ninja 150 R', S],
    ['Ninja 150 RR', S, ['Standard', 'SE']],
    ['Ninja RR Mono', S],
    ['Ninja 650', S],
    ['Ninja ZX-4RR', S],
    ['Ninja ZX-10R', S],
    ['Z125 Pro', S],
    ['Z250', S],
    ['Z250 SL', S],
    ['Z650', S],
    ['Z900', S],
    ['Vulcan S', S],
    ['Estrella', S],
    ['Eliminator', S],
    ['KLX 250', T],
    ['D-Tracker 150', T],
    ['D-Tracker 250', T],
    ['Versys 650', T],
  ] },
  Suzuki: { harga: 150000, model: [
    ['Spin', M],
    ['Skywave', M],
    ['Skydrive', M, ['Standard', 'Crossover']],
    ['Hayate', M],
    ['Nex', M],
    ["Let's", M],
    ['Smash', B, ['Standard', 'Titan']],
    ['Shogun', B, ['110', '125']],
    ['Axelo', B],
    ['Arashi', B],
    ['Satria 120', B, ['R', 'RU']],
    ['Satria FU 150', B],
    ['Thunder 125', S],
    ['Thunder 250', S],
    ['Inazuma 250', S],
    ['GSX150 Bandit', S],
    ['V-Strom 250 SX', T],
  ] },
  Vespa: { harga: 250000, model: [
    ['LX 150', M],
    ['S 125', M],
    ['S 150', M],
    ['946', M],
  ] },
  Benelli: { harga: 200000, model: [
    ['TNT 135', S],
    ['TNT 25', S],
    ['Motobi 200 Evo', S],
    ['Leoncino 500', S],
    ['Panarea 125', M],
    ['Zafferano 250', M],
    ['TRK 251', T],
    ['TRK 502', T],
  ] },
  KTM: { harga: 250000, model: [
    ['Duke 390', S],
    ['RC 250', S],
    ['RC 390', S],
    ['Adventure 390', T],
  ] },
  'Royal Enfield': { harga: 250000, model: [
    ['Bullet 350', S],
    ['Classic 500', S],
    ['Interceptor 650', S],
    ['Continental GT 650', S],
    ['Super Meteor 650', S],
    ['Scram 411', T],
  ] },
  TVS: { harga: 150000, model: [
    ['Neo XR', B],
    ['Rockz', B],
    ['Dazz', M],
    ['Callisto', M],
    ['Ntorq 125', M],
    ['Apache RTR 160', S],
    ['Apache RTR 200', S],
    ['Apache RR 310', S],
  ] },
  Bajaj: { harga: 150000, model: [
    ['Pulsar 180', S],
    ['Pulsar 200 NS', S],
    ['Pulsar 220F', S],
  ] },
  Piaggio: { harga: 200000, model: [
    ['Zip 100', M],
    ['Fly 125', M],
    ['Liberty 150', M],
    ['Medley 150', M],
  ] },
  Viar: { harga: 150000, model: [
    ['Q1', M],
    ['Vortex 250', S],
    ['Cross X 150', T],
  ] },
  Kymco: { harga: 150000, model: [
    ['Jetmatic', M],
    ['Like 150i', M],
    ['Downtown 250i', M],
    ['Xciting 400i', M],
    ['AK 550', M],
  ] },
  'Harley-Davidson': { harga: 250000, model: [
    ['Iron 883', S],
    ['Forty-Eight', S],
    ['Street Bob', S],
    ['Fat Boy', S],
    ['Road King', S],
    ['Street Glide', S],
    ['Pan America 1250', T, ['Standard', 'Special']],
  ] },
  Ducati: { harga: 250000, model: [
    ['Scrambler', S, ['Icon', 'Full Throttle', 'Nightshift']],
    ['Monster', S, ['Standard', 'Plus', 'SP']],
    ['Panigale V2', S],
    ['Panigale V4', S, ['Standard', 'S']],
    ['Streetfighter V4', S, ['Standard', 'S']],
    ['Diavel V4', S],
    ['Multistrada V4', T, ['Standard', 'S']],
    ['DesertX', T],
  ] },
  'BMW Motorrad': { harga: 250000, model: [
    ['G 310 R', S],
    ['S 1000 RR', S],
    ['R nineT', S],
    ['F 900 R', S],
    ['C 400 X', M],
    ['C 400 GT', M],
    ['G 310 GS', T],
    ['F 850 GS', T],
    ['R 1250 GS', T, ['Standard', 'Adventure']],
    ['R 1300 GS', T],
  ] },
  Triumph: { harga: 250000, model: [
    ['Speed 400', S],
    ['Scrambler 400 X', S],
    ['Trident 660', S],
    ['Street Triple 765', S, ['R', 'RS']],
    ['Speed Triple 1200', S, ['RS']],
    ['Speed Twin 900', S],
    ['Bonneville T120', S],
    ['Tiger 900', T, ['GT', 'Rally']],
  ] },
};

const kunci = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

(async () => {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER,
    password: process.env.DB_PASS, database: process.env.DB_NAME,
  });
  console.log(`Database: ${process.env.DB_NAME}  |  mode: ${JALANKAN ? 'MENJALANKAN' : 'uji (tidak ada yang diubah)'}\n`);

  // Kategori motor dari nama (Motor Bebek / Motor Matic / Motor Trail / Motor Sport)
  const [kat] = await db.query("SELECT id, name FROM vehicle_categories WHERE vehicle_type = 'motor'");
  const KATEGORI = {};
  for (const k of [B, M, T, S]) {
    const ada = kat.find((r) => r.name.toLowerCase().includes(k));
    if (!ada) throw new Error(`Kategori motor "${k}" tidak ditemukan di vehicle_categories.`);
    KATEGORI[k] = ada.id;
  }

  const [merek] = await db.query("SELECT id, name FROM car_brands WHERE vehicle_type = 'motor'");
  const [model] = await db.query(
    `SELECT m.id, m.brand_id, m.name, (SELECT COUNT(*) FROM car_variants v WHERE v.model_id = m.id) AS jml_varian
       FROM car_models m JOIN car_brands b ON b.id = m.brand_id WHERE b.vehicle_type = 'motor'`);

  let tMerek = 0, tModel = 0, tVarian = 0;
  if (JALANKAN) await db.beginTransaction();
  try {
    for (const [namaMerek, isi] of Object.entries(DATA)) {
      let brand = merek.find((r) => kunci(r.name) === kunci(namaMerek));
      const merekBaru = !brand;
      if (merekBaru) {
        tMerek++;
        brand = { id: null, name: namaMerek };
        if (JALANKAN) {
          const [r] = await db.query(
            "INSERT INTO car_brands (name, inspection_price, vehicle_type) VALUES (?, ?, 'motor')", [namaMerek, isi.harga]);
          brand.id = r.insertId;
        }
      }
      const baris = [];
      for (const [namaModel, k, varian = ['Standard']] of isi.model) {
        const ada = brand.id && model.find((m) => m.brand_id === brand.id && kunci(m.name) === kunci(namaModel));
        if (ada && ada.jml_varian > 0) continue;               // sudah lengkap -> tidak disentuh
        let modelId = ada ? ada.id : null;
        if (!ada) {
          tModel++;
          if (JALANKAN) {
            const [r] = await db.query(
              'INSERT INTO car_models (brand_id, name, category_id) VALUES (?, ?, ?)', [brand.id, namaModel, KATEGORI[k]]);
            modelId = r.insertId;
          }
        }
        tVarian += varian.length;
        if (JALANKAN) {
          for (const v of varian) await db.query('INSERT INTO car_variants (model_id, name) VALUES (?, ?)', [modelId, v]);
        }
        baris.push(`${ada ? '(varian) ' : ''}${namaModel} [${k}] ${varian.join(' / ')}`);
      }
      if (merekBaru || baris.length) {
        console.log(`${namaMerek}${merekBaru ? '  (MEREK BARU)' : ''}  +${baris.length} model`);
        baris.forEach((b) => console.log(`   ${b}`));
      }
    }
    if (JALANKAN) await db.commit();
  } catch (e) {
    if (JALANKAN) await db.rollback();
    throw e;
  }

  console.log(`\nTotal: ${tMerek} merek baru, ${tModel} model baru, ${tVarian} varian.`);
  if (!JALANKAN) console.log('Belum ada yang disimpan. Jalankan ulang dengan --jalankan untuk menyimpan.');
  else console.log('Selesai disimpan.');
  await db.end();
})().catch((e) => {
  console.error('Gagal:', e.message);
  process.exit(1);
});
