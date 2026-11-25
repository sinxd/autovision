// Pembukuan AutoVision untuk admin (26 Nov 2026): uang masuk, uang keluar,
// kewajiban yang belum dibayar, dan ringkasan pendapatan per periode.
//
//  Uang masuk   = pembayaran customer yang lunas (bookings.paid_at)
//  Uang keluar  = refund yang sudah ditransfer (refunds.processed_at)
//               + pencairan saldo inspektor yang sudah dibayar (wallet_transactions claim approved)
//  Pendapatan bersih = uang masuk - refund yang wajib dikembalikan - fee inspektor,
//               masing-masing menurut tanggal kejadiannya dalam periode.
//  Kewajiban    = keadaan saat ini (tidak mengikuti periode): refund yang belum
//               ditransfer dan saldo inspektor yang belum dicairkan.
// Pembayaran lewat tombol simulasi mode sandbox (payment_type 'sandbox') ditandai
// "simulasi" dan dapat disembunyikan. Biaya layanan Midtrans tidak tercatat di sini.
const db = require('../config/db');
const { buatXlsx } = require('../utils/xlsx');
const { formatTanggalJam } = require('../utils/tanggal');

const tglValid = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const angka = (v) => Math.round(Number(v || 0));

function bacaPeriode(q) {
  const sekarang = new Date(Date.now() + 7 * 3600 * 1000); // WIB
  const awalBulan = `${sekarang.toISOString().slice(0, 7)}-01`;
  const hariIni = sekarang.toISOString().slice(0, 10);
  let dari = tglValid(q.dari) ? q.dari : awalBulan;
  let sampai = tglValid(q.sampai) ? q.sampai : hariIni;
  if (dari > sampai) [dari, sampai] = [sampai, dari];
  return { dari, sampai, tanpaSimulasi: q.tanpa_simulasi === '1' || q.tanpa_simulasi === 'true' };
}

async function susunPembukuan({ dari, sampai, tanpaSimulasi }) {
  const simulasi = "COALESCE(b.payment_type, '') = 'sandbox'";
  const saring = tanpaSimulasi ? `AND NOT (${simulasi})` : '';

  // ── Uang masuk: pembayaran customer ──
  const [bayar] = await db.execute(
    `SELECT b.id, b.booking_number, b.paid_at AS tanggal, b.payment_type,
            COALESCE(b.inspection_price, vc.price, 0) AS nominal, (${simulasi}) AS simulasi,
            cu.name AS pihak, vc.name AS paket
       FROM bookings b
       JOIN users cu ON cu.id = b.customer_id
       LEFT JOIN vehicle_categories vc ON vc.id = b.category_id
      WHERE b.paid_at IS NOT NULL AND DATE(b.paid_at) BETWEEN ? AND ? ${saring}`,
    [dari, sampai]
  );

  // ── Uang keluar: refund yang sudah ditransfer ──
  const [refundKeluar] = await db.execute(
    `SELECT r.id, b.id AS booking_id, b.booking_number, r.processed_at AS tanggal, r.refund_amount AS nominal,
            r.refund_percent, r.bank_name, r.bank_account_number, cu.name AS pihak, (${simulasi}) AS simulasi
       FROM refunds r
       JOIN bookings b ON b.id = r.booking_id
       JOIN users cu ON cu.id = r.customer_id
      WHERE r.status = 'completed' AND r.processed_at IS NOT NULL
        AND DATE(r.processed_at) BETWEEN ? AND ? ${saring}`,
    [dari, sampai]
  );

  // ── Uang keluar: pencairan saldo inspektor yang sudah dibayar ──
  const [pencairan] = await db.execute(
    `SELECT w.id, COALESCE(w.processed_at, w.updated_at) AS tanggal, w.amount AS nominal,
            w.bank_name, w.bank_account_number, u.name AS pihak
       FROM wallet_transactions w
       JOIN users u ON u.id = w.inspector_id
      WHERE w.type = 'claim' AND w.status = 'approved'
        AND DATE(COALESCE(w.processed_at, w.updated_at)) BETWEEN ? AND ?`,
    [dari, sampai]
  );

  // ── Untuk pendapatan bersih: refund yang menjadi hak customer & fee inspektor ──
  const [[refundDiakui]] = await db.execute(
    `SELECT COALESCE(SUM(r.refund_amount), 0) AS total, COUNT(*) AS jumlah
       FROM refunds r JOIN bookings b ON b.id = r.booking_id
      WHERE r.status IN ('pending', 'processing', 'completed') AND DATE(r.created_at) BETWEEN ? AND ? ${saring}`,
    [dari, sampai]
  );
  const [[fee]] = await db.execute(
    `SELECT COALESCE(SUM(w.amount), 0) AS total, COUNT(*) AS jumlah
       FROM wallet_transactions w LEFT JOIN bookings b ON b.id = w.booking_id
      WHERE w.type = 'earning' AND w.status = 'approved' AND DATE(w.created_at) BETWEEN ? AND ? ${saring}`,
    [dari, sampai]
  );

  // ── Kewajiban saat ini ──
  const [[refundMenunggu]] = await db.execute(
    `SELECT COALESCE(SUM(refund_amount), 0) AS nominal, COUNT(*) AS jumlah
       FROM refunds WHERE status IN ('pending', 'processing')`
  );
  const [[pencairanMenunggu]] = await db.execute(
    `SELECT COALESCE(SUM(amount), 0) AS nominal, COUNT(*) AS jumlah
       FROM wallet_transactions WHERE type = 'claim' AND status = 'pending'`
  );
  const [saldo] = await db.execute(
    `SELECT u.id, u.name,
            COALESCE(SUM(CASE WHEN w.type = 'earning' AND w.status = 'approved' THEN w.amount END), 0)
          - COALESCE(SUM(CASE WHEN w.type = 'claim' AND w.status = 'approved' THEN w.amount END), 0) AS saldo,
            COALESCE(SUM(CASE WHEN w.type = 'claim' AND w.status = 'pending' THEN w.amount END), 0) AS diajukan
       FROM users u JOIN wallet_transactions w ON w.inspector_id = u.id
      WHERE u.role = 'inspector'
      GROUP BY u.id, u.name
     HAVING saldo > 0
      ORDER BY saldo DESC`
  );

  const riwayat = [
    ...bayar.map((r) => ({
      id: `bayar-${r.id}`, jenis: 'pembayaran', arah: 'masuk', tanggal: r.tanggal, nominal: angka(r.nominal),
      rujukan: r.booking_number, booking_id: r.id, pihak: r.pihak,
      keterangan: [`Pembayaran ${r.paket || 'inspeksi'}`, r.payment_type && r.payment_type !== 'sandbox' ? r.payment_type.replace(/_/g, ' ') : null]
        .filter(Boolean).join(' · '),
      simulasi: !!r.simulasi,
    })),
    ...refundKeluar.map((r) => ({
      id: `refund-${r.id}`, jenis: 'refund', arah: 'keluar', tanggal: r.tanggal, nominal: angka(r.nominal),
      rujukan: r.booking_number, booking_id: r.booking_id, pihak: r.pihak,
      keterangan: `Refund ${r.refund_percent}% ke ${[r.bank_name, r.bank_account_number].filter(Boolean).join(' ') || '-'}`,
      simulasi: !!r.simulasi,
    })),
    ...pencairan.map((r) => ({
      id: `pencairan-${r.id}`, jenis: 'pencairan', arah: 'keluar', tanggal: r.tanggal, nominal: angka(r.nominal),
      rujukan: `Klaim #${r.id}`, booking_id: null, pihak: r.pihak,
      keterangan: `Pencairan saldo inspektor ke ${[r.bank_name, r.bank_account_number].filter(Boolean).join(' ') || '-'}`,
      simulasi: false,
    })),
  ].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));

  const jumlah = (arr) => arr.reduce((s, r) => s + angka(r.nominal), 0);
  const masuk = jumlah(bayar);
  const keluarRefund = jumlah(refundKeluar);
  const keluarPencairan = jumlah(pencairan);
  const totalSaldo = saldo.reduce((s, r) => s + angka(r.saldo), 0);

  return {
    periode: { dari, sampai, tanpa_simulasi: tanpaSimulasi },
    ringkasan: {
      masuk, jumlah_pembayaran: bayar.length,
      keluar: keluarRefund + keluarPencairan, keluar_refund: keluarRefund, keluar_pencairan: keluarPencairan,
      selisih_kas: masuk - keluarRefund - keluarPencairan,
      refund_diakui: angka(refundDiakui.total), fee_inspektor: angka(fee.total),
      pendapatan_bersih: masuk - angka(refundDiakui.total) - angka(fee.total),
    },
    kewajiban: {
      refund_menunggu: { nominal: angka(refundMenunggu.nominal), jumlah: Number(refundMenunggu.jumlah) },
      pencairan_menunggu: { nominal: angka(pencairanMenunggu.nominal), jumlah: Number(pencairanMenunggu.jumlah) },
      saldo_inspektor: {
        nominal: totalSaldo,
        rincian: saldo.map((r) => ({ id: r.id, nama: r.name, saldo: angka(r.saldo), diajukan: angka(r.diajukan) })),
      },
    },
    riwayat,
  };
}

// GET /api/admin/pembukuan?dari=YYYY-MM-DD&sampai=YYYY-MM-DD&tanpa_simulasi=1
const getPembukuan = async (req, res) => {
  try {
    res.json(await susunPembukuan(bacaPeriode(req.query)));
  } catch (e) {
    console.error('[pembukuan]', e.message);
    res.status(500).json({ message: 'Gagal memuat pembukuan.' });
  }
};

// GET /api/admin/pembukuan/excel?... -> berkas .xlsx (sheet Ringkasan & Riwayat)
const unduhPembukuan = async (req, res) => {
  try {
    const p = bacaPeriode(req.query);
    const d = await susunPembukuan(p);
    const r = d.ringkasan;
    const k = d.kewajiban;
    const tgl = (s) => s.split('-').reverse().join('/');
    const JENIS = { pembayaran: 'Pembayaran', refund: 'Refund', pencairan: 'Pencairan inspektor' };

    const ringkasan = {
      nama: 'Ringkasan',
      kolom: [{ judul: 'Keterangan', lebar: 46 }, { judul: 'Nominal (Rp)', lebar: 18, angka: true }],
      baris: [
        [`Periode ${tgl(p.dari)} – ${tgl(p.sampai)}${p.tanpaSimulasi ? ' (tanpa simulasi)' : ''}`, null],
        ['Uang masuk (pembayaran customer)', r.masuk],
        ['Uang keluar — refund ditransfer', r.keluar_refund],
        ['Uang keluar — pencairan inspektor', r.keluar_pencairan],
        ['Selisih kas (masuk − keluar)', r.selisih_kas],
        [null, null],
        ['Refund yang wajib dikembalikan', r.refund_diakui],
        ['Fee inspektor', r.fee_inspektor],
        ['Pendapatan bersih AutoVision', r.pendapatan_bersih],
        [null, null],
        [`Kewajiban per ${formatTanggalJam(new Date())}`, null],
        [`Refund belum ditransfer (${k.refund_menunggu.jumlah})`, k.refund_menunggu.nominal],
        [`Pencairan inspektor menunggu (${k.pencairan_menunggu.jumlah})`, k.pencairan_menunggu.nominal],
        ['Saldo inspektor belum dicairkan', k.saldo_inspektor.nominal],
        [null, null],
        ['Biaya layanan Midtrans tidak termasuk dalam pembukuan ini.', null],
      ],
      barisTebal: [1, 5, 9, 11],
    };
    const riwayat = {
      nama: 'Riwayat',
      kolom: [
        { judul: 'Tanggal', lebar: 22 }, { judul: 'Jenis', lebar: 20 }, { judul: 'Rujukan', lebar: 20 },
        { judul: 'Pihak', lebar: 24 }, { judul: 'Keterangan', lebar: 44 },
        { judul: 'Masuk (Rp)', lebar: 15, angka: true }, { judul: 'Keluar (Rp)', lebar: 15, angka: true },
      ],
      baris: d.riwayat.map((x) => [
        x.tanggal ? formatTanggalJam(x.tanggal) : '-',
        JENIS[x.jenis] + (x.simulasi ? ' (simulasi)' : ''),
        x.rujukan, x.pihak, x.keterangan,
        x.arah === 'masuk' ? x.nominal : null,
        x.arah === 'keluar' ? x.nominal : null,
      ]),
    };
    const total = d.riwayat.length + 1;
    riwayat.baris.push([null, null, null, null, 'Total', r.masuk, r.keluar]);
    riwayat.barisTebal = [total];

    const buf = buatXlsx([ringkasan, riwayat]);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Pembukuan_AutoVision_${p.dari}_${p.sampai}.xlsx"`);
    res.send(buf);
  } catch (e) {
    console.error('[pembukuan] excel:', e.message);
    res.status(500).json({ message: 'Gagal membuat berkas Excel.' });
  }
};

module.exports = { getPembukuan, unduhPembukuan };
