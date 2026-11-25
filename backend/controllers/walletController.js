const db = require('../config/db');
const path = require('path');
const fs = require('fs');
const { sendEmail, emailTemplate, linkWeb } = require('../utils/sendEmail');
const { logActivity } = require('../utils/activityLog');

const rupiah = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`;

// Rekening pencairan inspektor. Nomor rekening hanya angka (spasi/strip dibuang).
function bacaRekening(body = {}) {
  return {
    bank_name: String(body.bank_name || '').trim().slice(0, 60),
    bank_account_number: String(body.bank_account_number || '').replace(/[\s-]/g, '').slice(0, 40),
    bank_account_name: String(body.bank_account_name || '').trim().slice(0, 100),
  };
}
function cekRekening(r) {
  if (r.bank_name.length < 2) return 'Nama bank wajib diisi.';
  if (!/^\d{5,30}$/.test(r.bank_account_number)) return 'Nomor rekening harus berupa 5–30 digit angka.';
  if (r.bank_account_name.length < 2) return 'Nama pemilik rekening wajib diisi.';
  return null;
}
async function rekeningInspektor(inspectorId, conn = db) {
  const [rows] = await conn.execute(
    'SELECT bank_name, bank_account_number, bank_account_name FROM users WHERE id = ?', [inspectorId]);
  const r = rows[0] || {};
  return r.bank_name && r.bank_account_number && r.bank_account_name
    ? { bank_name: r.bank_name, bank_account_number: r.bank_account_number, bank_account_name: r.bank_account_name }
    : null;
}

// ── Fee inspektor ────────────────────────────────────────────────────────────
// Porsi inspektor = PERSENTASE dari harga paket inspeksi (bukan nominal tetap),
// sehingga paket yang lebih mahal memberi fee yang lebih besar. Persentase
// disimpan di app_settings: fee_percent_mobil & fee_percent_motor.
const PERSEN_DEFAULT = 70;

async function getFeePercent(vehicleType) {
  const key = vehicleType === 'motor' ? 'fee_percent_motor' : 'fee_percent_mobil';
  try {
    const [rows] = await db.execute('SELECT setting_value FROM app_settings WHERE setting_key = ?', [key]);
    if (rows.length) {
      const v = Number(rows[0].setting_value);
      if (!Number.isNaN(v) && v >= 0 && v <= 100) return v;
    }
  } catch (e) { /* pakai default */ }
  return PERSEN_DEFAULT;
}

// Harga paket yang benar-benar dibayar customer untuk booking ini.
async function getHargaInspeksi(bookingId) {
  const [rows] = await db.execute(
    `SELECT COALESCE(b.inspection_price, vcat.price, cb.inspection_price, 0) AS harga
     FROM bookings b
     LEFT JOIN vehicle_categories vcat ON b.category_id = vcat.id
     LEFT JOIN car_brands cb ON cb.id = (SELECT x.car_brand_id FROM inspections x WHERE x.booking_id = b.id)
     WHERE b.id = ?`,
    [bookingId]
  );
  return Number(rows[0]?.harga || 0);
}

// Kredit penghasilan inspektor saat hasil inspeksi DIVERIFIKASI admin
// (dipanggil dari inspectionController.verifyInspection dan adminController).
// Idempotent: tidak menggandakan bila earning utk booking ini sudah ada.
async function creditInspectorEarning(inspectorId, bookingId, vehicleType) {
  if (!inspectorId) return;
  try {
    const [dup] = await db.execute(
      "SELECT id FROM wallet_transactions WHERE type = 'earning' AND booking_id = ?",
      [bookingId]
    );
    if (dup.length > 0) return; // sudah dikredit
    const persen = await getFeePercent(vehicleType);
    const harga = await getHargaInspeksi(bookingId);
    const fee = Math.round((harga * persen) / 100);
    if (fee <= 0) {
      console.warn(`[wallet] fee booking ${bookingId} = 0 (harga paket tidak ditemukan) — tidak dikredit.`);
      return;
    }
    await db.execute(
      `INSERT INTO wallet_transactions (inspector_id, type, amount, status, booking_id, note)
       VALUES (?, 'earning', ?, 'approved', ?, ?)`,
      [inspectorId, fee, bookingId,
       `Fee inspeksi ${vehicleType || 'mobil'} — ${persen}% dari Rp ${harga.toLocaleString('id-ID')}`.slice(0, 255)]
    );
  } catch (e) {
    // UNIQUE (type, booking_id) menolak fee ganda bila dua verifikasi berjalan
    // bersamaan — itu perilaku yang diinginkan, bukan kegagalan.
    if (e && e.code === 'ER_DUP_ENTRY') return;
    console.error('[wallet] creditInspectorEarning:', e.message);
  }
}

// Hitung ringkasan saldo seorang inspektor.
async function computeBalance(inspectorId) {
  const num = (r) => Number(r[0]?.total || 0);
  const [earn] = await db.execute(
    "SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions WHERE inspector_id = ? AND type='earning' AND status='approved'", [inspectorId]);
  const [clA] = await db.execute(
    "SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions WHERE inspector_id = ? AND type='claim' AND status='approved'", [inspectorId]);
  const [clP] = await db.execute(
    "SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions WHERE inspector_id = ? AND type='claim' AND status='pending'", [inspectorId]);
  const earned = num(earn), claimed = num(clA), pending = num(clP);
  return { earned, claimed, pending, available: earned - claimed - pending };
}

// GET /api/wallet — inspektor melihat saldo, rekening pencairan, dan riwayat.
const getWallet = async (req, res) => {
  try {
    const inspectorId = req.user.id;
    const summary = await computeBalance(inspectorId);
    const [txns] = await db.execute(
      `SELECT id, type, amount, status, booking_id, note, created_at,
              bank_name, bank_account_number, bank_account_name, proof_image, admin_note, processed_at
       FROM wallet_transactions WHERE inspector_id = ? ORDER BY created_at DESC LIMIT 100`,
      [inspectorId]
    );
    res.json({ ...summary, bank: await rekeningInspektor(inspectorId), transactions: txns });
  } catch (e) {
    console.error('[wallet] getWallet:', e.message);
    res.status(500).json({ message: 'Gagal memuat saldo.' });
  }
};

// PUT /api/wallet/bank — inspektor menyimpan/mengubah rekening pencairan.
// Klaim yang sudah diajukan tetap memakai rekening saat klaim dibuat.
const updateBank = async (req, res) => {
  try {
    const r = bacaRekening(req.body);
    const salah = cekRekening(r);
    if (salah) return res.status(400).json({ message: salah });
    await db.execute(
      'UPDATE users SET bank_name = ?, bank_account_number = ?, bank_account_name = ? WHERE id = ?',
      [r.bank_name, r.bank_account_number, r.bank_account_name, req.user.id]
    );
    await logActivity(req.user.id, 'Rekening Pencairan', `Memperbarui rekening pencairan (${r.bank_name})`);
    res.json({ message: 'Rekening pencairan tersimpan.', bank: r });
  } catch (e) {
    console.error('[wallet] updateBank:', e.message);
    res.status(500).json({ message: 'Gagal menyimpan rekening.' });
  }
};

// POST /api/wallet/claim — inspektor mengajukan klaim pencairan.
const requestClaim = async (req, res) => {
  const inspectorId = req.user.id;
  const amount = Math.round(Number(req.body.amount));
  if (!amount || amount <= 0) return res.status(400).json({ message: 'Nominal klaim tidak valid.' });

  // Admin perlu tahu ke mana dana ditransfer: rekening wajib ada lebih dulu.
  const rek = await rekeningInspektor(inspectorId).catch(() => null);
  if (!rek) {
    return res.status(400).json({ code: 'BANK_REQUIRED', message: 'Lengkapi rekening pencairan terlebih dahulu.' });
  }

  // Cek saldo dan simpan klaim HARUS dalam satu transaksi dengan penguncian
  // baris. Tanpa ini, dua permintaan bersamaan sama-sama lolos pengecekan
  // saldo yang sama (time-of-check/time-of-use) sehingga total pencairan bisa
  // melebihi saldo yang dimiliki.
  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT type, status, amount FROM wallet_transactions
       WHERE inspector_id = ? FOR UPDATE`,
      [inspectorId]
    );
    const sum = (t, s) => rows
      .filter(r => r.type === t && r.status === s)
      .reduce((a, r) => a + Number(r.amount || 0), 0);
    const available = sum('earning', 'approved') - sum('claim', 'approved') - sum('claim', 'pending');

    if (amount > available) {
      await conn.rollback();
      return res.status(400).json({ message: `Nominal melebihi saldo tersedia (Rp ${available.toLocaleString('id-ID')}).` });
    }

    // Rekening disalin ke baris klaim: bila inspektor mengganti rekening
    // kemudian, klaim ini tetap ditransfer ke rekening yang ia pilih saat mengajukan.
    await conn.execute(
      `INSERT INTO wallet_transactions
         (inspector_id, type, amount, status, note, bank_name, bank_account_number, bank_account_name)
       VALUES (?, 'claim', ?, 'pending', ?, ?, ?, ?)`,
      [inspectorId, amount, String(req.body.note || 'Pengajuan pencairan').slice(0, 255),
       rek.bank_name, rek.bank_account_number, rek.bank_account_name]
    );
    await conn.commit();
    res.status(201).json({ message: 'Klaim diajukan. Menunggu persetujuan admin.' });
  } catch (e) {
    if (conn) { try { await conn.rollback(); } catch (_) {} }
    console.error('[wallet] requestClaim:', e.message);
    res.status(500).json({ message: 'Gagal mengajukan klaim.' });
  } finally {
    if (conn) conn.release();
  }
};

// GET /api/admin/claims?status=pending|approved|rejected|all — daftar klaim.
const getClaims = async (req, res) => {
  try {
    const status = req.query.status || 'pending';
    const where = status === 'all' ? '' : 'AND w.status = ?';
    const params = status === 'all' ? [] : [status];
    const [rows] = await db.execute(
      `SELECT w.id, w.inspector_id, w.amount, w.status, w.note, w.created_at,
              w.proof_image, w.admin_note, w.processed_at,
              COALESCE(w.bank_name, u.bank_name) AS bank_name,
              COALESCE(w.bank_account_number, u.bank_account_number) AS bank_account_number,
              COALESCE(w.bank_account_name, u.bank_account_name) AS bank_account_name,
              u.name AS inspector_name, u.email AS inspector_email, u.phone AS inspector_phone,
              adm.name AS processed_by_name
       FROM wallet_transactions w
       JOIN users u ON w.inspector_id = u.id
       LEFT JOIN users adm ON w.processed_by = adm.id
       WHERE w.type = 'claim' ${where} ORDER BY w.created_at DESC`,
      params
    );
    res.json(rows);
  } catch (e) {
    console.error('[wallet] getClaims:', e.message);
    res.status(500).json({ message: 'Gagal memuat klaim.' });
  }
};

// PUT /api/admin/claims/:id — admin memproses klaim.
//   approve: admin SUDAH mentransfer dana -> wajib unggah bukti transfer (field 'proof').
//   reject : wajib alasan (admin_note).
// Inspektor diberi tahu lewat notifikasi aplikasi dan email (bukti terlampir).
const reviewClaim = async (req, res) => {
  const buangBukti = () => { if (req.file?.path) fs.unlink(req.file.path, () => {}); };
  try {
    const { id } = req.params;
    const action = req.body.action; // 'approve' | 'reject'
    const adminNote = String(req.body.admin_note || '').trim().slice(0, 255);
    if (!['approve', 'reject'].includes(action)) { buangBukti(); return res.status(400).json({ message: 'Aksi tidak valid.' }); }
    if (action === 'approve' && !req.file) {
      return res.status(400).json({ message: 'Unggah bukti transfer terlebih dahulu.' });
    }
    if (action === 'reject' && !adminNote) {
      buangBukti();
      return res.status(400).json({ message: 'Alasan penolakan wajib diisi.' });
    }
    const proof = action === 'approve' ? req.file.filename : null;

    // Kunci baris klaim: mencegah dua permintaan bersamaan sama-sama melihat
    // status 'pending' lalu memprosesnya dua kali.
    const conn = await db.getConnection();
    let klaim;
    try {
      await conn.beginTransaction();
      const [r] = await conn.execute(
        "SELECT * FROM wallet_transactions WHERE id = ? AND type='claim' FOR UPDATE", [id]
      );
      klaim = r[0];
      if (!klaim) { await conn.rollback(); conn.release(); buangBukti(); return res.status(404).json({ message: 'Klaim tidak ditemukan.' }); }
      if (klaim.status !== 'pending') { await conn.rollback(); conn.release(); buangBukti(); return res.status(400).json({ message: 'Klaim sudah diproses.' }); }

      // Klaim lama (sebelum fitur rekening) belum menyimpan salinan rekening.
      let rek = klaim.bank_account_number
        ? { bank_name: klaim.bank_name, bank_account_number: klaim.bank_account_number, bank_account_name: klaim.bank_account_name }
        : await rekeningInspektor(klaim.inspector_id, conn);
      if (action === 'approve' && !rek) {
        await conn.rollback(); conn.release(); buangBukti();
        return res.status(400).json({ message: 'Inspektor belum mengisi rekening pencairan.' });
      }
      rek = rek || {};
      const newStatus = action === 'approve' ? 'approved' : 'rejected';
      await conn.execute(
        `UPDATE wallet_transactions
         SET status = ?, proof_image = ?, admin_note = ?, processed_by = ?, processed_at = CURRENT_TIMESTAMP,
             bank_name = COALESCE(bank_name, ?), bank_account_number = COALESCE(bank_account_number, ?),
             bank_account_name = COALESCE(bank_account_name, ?)
         WHERE id = ?`,
        [newStatus, proof, adminNote || null, req.user.id,
         rek.bank_name || null, rek.bank_account_number || null, rek.bank_account_name || null, id]
      );
      await conn.commit();
      klaim = { ...klaim, ...rek };
    } catch (err) {
      try { await conn.rollback(); } catch (_) {}
      conn.release();
      throw err;
    }
    conn.release();

    const judul = action === 'approve' ? 'Pencairan Saldo Dibayar' : 'Pencairan Saldo Ditolak';
    const rekText = `${klaim.bank_name || '-'} ${klaim.bank_account_number || ''} a.n. ${klaim.bank_account_name || '-'}`;
    try {
      await db.execute(
        'INSERT INTO notifications (user_id, title, message, type, booking_id) VALUES (?, ?, ?, ?, NULL)',
        [klaim.inspector_id, judul,
         action === 'approve'
           ? `Pencairan ${rupiah(klaim.amount)} telah ditransfer ke ${rekText}.`
           : `Pengajuan pencairan ${rupiah(klaim.amount)} ditolak. Alasan: ${adminNote}`,
         action === 'approve' ? 'success' : 'warning']
      );
    } catch (e) { /* notif opsional */ }

    // Email ke inspektor; bukti transfer disisipkan sebagai gambar inline (CID)
    // karena file di /uploads diproteksi token.
    try {
      const [[ins]] = await db.execute('SELECT name, email FROM users WHERE id = ?', [klaim.inspector_id]);
      if (ins?.email) {
        const jalurBukti = proof ? path.join(__dirname, '..', 'uploads', proof) : null;
        const adaBukti = jalurBukti && fs.existsSync(jalurBukti);
        await sendEmail({
          to: ins.email,
          subject: `${judul} — ${rupiah(klaim.amount)}`,
          html: emailTemplate({
            title: judul,
            name: ins.name,
            lines: [action === 'approve'
              ? 'Pengajuan pencairan saldo Anda telah kami transfer.'
              : 'Pengajuan pencairan saldo Anda tidak dapat kami setujui.'],
            info: action === 'approve'
              ? [
                  ['Nominal', rupiah(klaim.amount)],
                  ['Rekening tujuan', rekText],
                  ...(adminNote ? [['Catatan', adminNote]] : []),
                ]
              : [['Nominal', rupiah(klaim.amount)], ['Alasan', adminNote || '-']],
            button: { label: 'Lihat Saldo', url: linkWeb('/inspector/wallet') },
            afterLines: action === 'approve'
              ? [
                  'Dana biasanya masuk dalam 1×24 jam tergantung bank penerima.',
                  ...(adaBukti ? ['Bukti transfer terlampir di bawah.'] : []),
                ]
              : ['Saldo tersebut kembali tersedia dan dapat Anda ajukan ulang.'],
            ...(adaBukti ? { image: { cid: 'buktitransfer', caption: 'Bukti Transfer' } } : {}),
          }),
          ...(adaBukti ? { attachments: [{ filename: proof, path: jalurBukti, cid: 'buktitransfer' }] } : {}),
        });
      }
    } catch (e) { console.error('[wallet] email klaim:', e.message); }

    await logActivity(req.user?.id, action === 'approve' ? 'Pencairan Saldo Dibayar' : 'Pencairan Saldo Ditolak',
      `Klaim #${id} ${rupiah(klaim.amount)}${action === 'approve' ? ` ke ${rekText}` : ` — ${adminNote}`}`);

    res.json({ message: action === 'approve' ? 'Pencairan ditandai sudah ditransfer.' : 'Klaim ditolak.' });
  } catch (e) {
    buangBukti();
    console.error('[wallet] reviewClaim:', e.message);
    res.status(500).json({ message: 'Gagal memproses klaim.' });
  }
};

// GET /api/admin/fees & PUT /api/admin/fees — atur PERSENTASE fee inspektor.
// Respons menyertakan simulasi per paket agar admin melihat dampaknya.
async function buildFeeResponse() {
  const fee_percent_mobil = await getFeePercent('mobil');
  const fee_percent_motor = await getFeePercent('motor');
  let preview = [];
  try {
    const [cats] = await db.execute('SELECT name, vehicle_type, price FROM vehicle_categories ORDER BY vehicle_type, price');
    preview = cats.map((c) => {
      const price = Number(c.price || 0);
      const persen = c.vehicle_type === 'motor' ? fee_percent_motor : fee_percent_mobil;
      const inspector_fee = Math.round((price * persen) / 100);
      return { name: c.name, vehicle_type: c.vehicle_type, price, percent: persen, inspector_fee, platform_fee: price - inspector_fee };
    });
  } catch (e) { /* tabel kategori opsional */ }
  return { fee_percent_mobil, fee_percent_motor, preview };
}

const getFees = async (req, res) => {
  try {
    res.json(await buildFeeResponse());
  } catch (e) {
    res.status(500).json({ message: 'Gagal memuat fee.' });
  }
};
const updateFees = async (req, res) => {
  try {
    const entri = [
      ['fee_percent_mobil', req.body.fee_percent_mobil],
      ['fee_percent_motor', req.body.fee_percent_motor],
    ].filter(([, v]) => v !== undefined && v !== null && v !== '');
    if (entri.length === 0) return res.status(400).json({ message: 'Tidak ada persentase fee yang dikirim.' });
    for (const [, v] of entri) {
      const n = Number(v);
      if (Number.isNaN(n) || n < 0 || n > 100) {
        return res.status(400).json({ message: 'Persentase fee harus berupa angka 0 sampai 100.' });
      }
    }
    for (const [key, v] of entri) {
      await db.execute(
        `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, String(Math.round(Number(v) * 100) / 100)]
      );
    }
    res.json({ message: 'Fee diperbarui.', ...(await buildFeeResponse()) });
  } catch (e) {
    console.error('[wallet] updateFees:', e.message);
    res.status(500).json({ message: 'Gagal memperbarui fee.' });
  }
};

module.exports = {
  creditInspectorEarning, getWallet, updateBank, requestClaim, getClaims, reviewClaim, getFees, updateFees,
  // dipakai middleware kode konfirmasi email (routes/walletRoutes.js)
  bacaRekening, cekRekening, rekeningInspektor, computeBalance,
};
