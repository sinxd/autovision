// Sekali jalan: hitung ulang kolom vin_manufacturer untuk inspeksi yang sudah
// tersimpan, memakai tabel WMI terbaru di utils/vinDecoder.js.
// Jalankan dari folder backend:  node scripts/perbaruiProdusenVin.js
const db = require('../config/db');
const { decodeWMI } = require('../utils/vinDecoder');

(async () => {
  try {
    const [rows] = await db.execute(
      "SELECT id, vin, vin_manufacturer FROM inspections WHERE vin IS NOT NULL AND vin <> ''"
    );
    let berubah = 0;
    for (const r of rows) {
      const baru = decodeWMI(r.vin);
      if ((baru || null) !== (r.vin_manufacturer || null)) {
        await db.execute('UPDATE inspections SET vin_manufacturer = ? WHERE id = ?', [baru, r.id]);
        console.log(`#${r.id} ${r.vin.slice(0, 3)}: ${r.vin_manufacturer || '(kosong)'} -> ${baru || '(tidak dikenal)'}`);
        berubah++;
      }
    }
    console.log(`Selesai. ${berubah} dari ${rows.length} inspeksi diperbarui.`);
  } catch (e) {
    console.error('Gagal:', e.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
})();
