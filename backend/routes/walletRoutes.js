const express = require('express');
const router = express.Router();
const wallet = require('../controllers/walletController');
const { protect, authorize } = require('../middleware/auth');
const { wajibKodeEmail } = require('../middleware/kodeAksi');
const kodeEmail = require('../utils/kodeEmail');
const emailAdmin = require('../utils/emailAdmin');

router.use(protect);
router.use(authorize('inspector'));

const rupiah = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`;
const teksRekening = (r) => `${r.bank_name} ${kodeEmail.samarkanRekening(r.bank_account_number)} a.n. ${r.bank_account_name}`;

router.get('/', wallet.getWallet);

// Rekening pencairan (wajib sebelum klaim). Mengganti rekening yang sudah ada
// perlu kode konfirmasi dari email; pengisian pertama kali tidak.
router.put('/bank', async (req, res, next) => {
  const ada = await wallet.rekeningInspektor(req.user.id).catch(() => null);
  if (!ada) return wallet.updateBank(req, res, next);
  next();
}, wajibKodeEmail('rekening', {
  muatan: (req) => wallet.bacaRekening(req.body),
  periksa: async (req, r) => wallet.cekRekening(r),
  rincian: async (req, r) => [['Rekening baru', teksRekening(r)]],
  setelah: (req, r, body, user) => kodeEmail.peringatanRekeningDiganti(user, r, req),
}), wallet.updateBank);

// Pengajuan pencairan saldo: perlu kode konfirmasi dari email.
router.post('/claim', wajibKodeEmail('pencairan', {
  muatan: (req) => ({ amount: Math.round(Number(req.body.amount)) || 0 }),
  periksa: async (req, m) => {
    if (!m.amount || m.amount <= 0) return 'Nominal klaim tidak valid.';
    const rek = await wallet.rekeningInspektor(req.user.id).catch(() => null);
    if (!rek) return { code: 'BANK_REQUIRED', message: 'Lengkapi rekening pencairan terlebih dahulu.' };
    const { available } = await wallet.computeBalance(req.user.id);
    if (m.amount > available) return `Nominal melebihi saldo tersedia (${rupiah(available)}).`;
    return null;
  },
  rincian: async (req, m) => {
    const rek = await wallet.rekeningInspektor(req.user.id);
    return [['Nominal', rupiah(m.amount)], ['Rekening tujuan', rek ? teksRekening(rek) : '-']];
  },
  setelah: (req, m, body, user) => emailAdmin.pencairanBaru(user, m.amount),
}), wallet.requestClaim);

module.exports = router;
