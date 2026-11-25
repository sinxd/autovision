// Kode konfirmasi lewat email untuk aksi keuangan inspektor (26 Nov 2026).
//
// Dipasang di route sebelum controller, sehingga logika controller tidak berubah:
//   1. Permintaan tanpa `kode`  -> data diperiksa, kode dikirim ke email, balasan 428 { butuh_kode: true }.
//   2. Permintaan dengan `kode` -> kode diperiksa (harus untuk data yang sama persis), lalu diteruskan ke controller.
//   3. Setelah controller berhasil (status 2xx) -> fungsi `setelah` dijalankan (mis. email ke admin).
//   Saat mode sandbox menyala & user adalah akun penguji, langkah kode dilewati: data tetap diperiksa lalu langsung diteruskan.
const db = require('../config/db');
const kodeEmail = require('../utils/kodeEmail');
const { sandboxUntuk } = require('../utils/sandbox');

/**
 * @param {string} tujuan - 'pencairan' | 'rekening'
 * @param {object} o
 * @param {(req) => object} o.muatan - data yang dikonfirmasi; kode hanya berlaku untuk data ini
 * @param {(req, muatan) => Promise<string|null>} [o.periksa] - validasi sebelum kode dikirim (kembalikan pesan bila salah)
 * @param {(req, muatan) => Promise<Array>} [o.rincian] - baris rincian [label, nilai] di email kode
 * @param {(req, muatan, body) => Promise<void>} [o.setelah] - dijalankan setelah controller berhasil
 */
function wajibKodeEmail(tujuan, { muatan, periksa, rincian, setelah }) {
  return async (req, res, next) => {
    try {
      const data = muatan(req);
      const [[user]] = await db.execute('SELECT id, name, email FROM users WHERE id = ?', [req.user.id]);

      const lewati = await sandboxUntuk(user.id);

      if (lewati) {
        const salah = periksa ? await periksa(req, data) : null;
        if (salah) return res.status(400).json(typeof salah === 'string' ? { message: salah } : salah);
      } else if (!req.body.kode) {
        const salah = periksa ? await periksa(req, data) : null;
        if (salah) return res.status(400).json(typeof salah === 'string' ? { message: salah } : salah);
        const { kode } = await kodeEmail.buatKode(user.id, tujuan, { muatan: data });
        await kodeEmail.kirimEmailKode(user, tujuan, kode, { info: rincian ? await rincian(req, data) : [], req });
        return res.status(428).json({
          butuh_kode: true,
          email: kodeEmail.samarkanEmail(user.email),
          berlaku_menit: kodeEmail.BERLAKU_MENIT,
          message: `Kode konfirmasi telah dikirim ke ${kodeEmail.samarkanEmail(user.email)}.`,
        });
      }

      if (!lewati) await kodeEmail.cekKode({ userId: user.id, tujuan, kode: req.body.kode, muatan: data });

      if (setelah) {
        const jsonAsli = res.json.bind(res);
        res.json = (body) => {
          if (res.statusCode < 300) {
            Promise.resolve(setelah(req, data, body, user)).catch((e) => console.error(`[kode ${tujuan}] setelah:`, e.message));
          }
          return jsonAsli(body);
        };
      }
      next();
    } catch (e) {
      if (e instanceof kodeEmail.KodeError) return res.status(e.status).json({ message: e.message, ...e.extra });
      console.error(`[kode ${tujuan}]`, e.message);
      res.status(500).json({ message: 'Gagal memproses kode konfirmasi.' });
    }
  };
}

module.exports = { wajibKodeEmail };
