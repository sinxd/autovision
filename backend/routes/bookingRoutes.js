const express = require('express');
const router = express.Router();
const { createBooking, getBookings, getBookingById, cancelBooking, acceptJob, rejectJob, startInspection, reportIssue, createReview, acceptReschedule, declineReschedule, updateRefundAccount, ubahHargaPenawaran } = require('../controllers/bookingController');
const { protect, authorize } = require('../middleware/auth');
const { validateBooking } = require('../middleware/validate');

router.use(protect);

router.route('/')
  .get(getBookings)
  .post(validateBooking, createBooking);

router.route('/:id')
  .get(getBookingById);

router.put('/:id/cancel', cancelBooking);
// Customer melengkapi rekening tujuan refund (booking lunas yang dibatalkan)
router.put('/:id/refund-account', updateRefundAccount);
// Customer mengisi/mengubah harga yang ditawarkan penjual (penilaian kesesuaian harga)
router.put('/:id/harga-penawaran', authorize('customer'), ubahHargaPenawaran);
router.put('/:id/accept', acceptJob);
router.put('/:id/reject', rejectJob);
router.put('/:id/start', startInspection);
 router.put('/:id/report-issue', reportIssue);
 router.post('/:id/review', createReview);
// Konfirmasi jadwal ulang oleh customer
router.put('/:id/reschedule/accept', acceptReschedule);
router.put('/:id/reschedule/decline', declineReschedule);

module.exports = router;
