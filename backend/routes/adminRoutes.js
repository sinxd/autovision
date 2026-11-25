const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');
const wallet = require('../controllers/walletController');
const refund = require('../controllers/refundController');
const upload = require('../middleware/upload');
const sandbox = require('../controllers/sandboxController');
const pembukuan = require('../controllers/pembukuanController');

router.use(protect);
router.use(authorize('admin'));

// Pembukuan: uang masuk/keluar, kewajiban, pendapatan bersih (+ unduh Excel)
router.get('/pembukuan', pembukuan.getPembukuan);
router.get('/pembukuan/excel', pembukuan.unduhPembukuan);

// Fase 7: klaim pencairan inspektor + pengaturan fee
router.get('/claims', wallet.getClaims);
// Setujui = dana sudah ditransfer -> bukti transfer wajib (field 'proof'); tolak = alasan wajib
router.put('/claims/:id', upload.single('proof'), upload.compressImage, wallet.reviewClaim);
router.get('/fees', wallet.getFees);
router.put('/fees', wallet.updateFees);

// Refund pembatalan booking berbayar (transfer manual + bukti transfer)
router.get('/refunds', refund.getRefunds);
router.put('/refunds/:id', upload.single('proof'), upload.compressImage, refund.reviewRefund);

router.get('/stats', adminController.getStats);
router.get('/activity-logs', adminController.getActivityLogs);
router.get('/users', adminController.getAllUsers);
router.get('/users/:id/profile', adminController.getUserProfileAdmin);
router.post('/users', adminController.createUser);
router.put('/users/:id', adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);
router.put('/users/:id/status', adminController.toggleUserStatus);
 router.put('/users/:id/reset-password', adminController.resetUserPassword);
router.put('/bookings/:id/assign', adminController.assignInspector);
router.get('/inspectors/:id/schedule', adminController.getInspectorSchedule);
router.put('/bookings/:id', adminController.updateBookingAdmin);
// Hapus booking beserta inspeksinya — hanya saat mode sandbox menyala
router.delete('/bookings/:id', sandbox.hapusBookingSandbox);
// Tandai / lepas akun penguji (kelonggaran mode sandbox hanya untuk akun penguji)
router.put('/users/:id/penguji', sandbox.aturPenguji);
router.get('/contact-messages', adminController.getContactMessages);
router.delete('/contact-messages/:id', adminController.deleteContactMessage);

module.exports = router;
