const express = require('express');
const router = express.Router();
const { getPaymentSnapToken, paymentCallback, checkPaymentStatus, simulatePayment } = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');

// 1. Webhook callback from Midtrans (Public endpoint, must NOT have protect middleware)
router.post('/callback', paymentCallback);

// 2. Obtain Snap token for a booking (Private customer endpoint)
router.post('/:id/pay', protect, getPaymentSnapToken);

// 3. Cek & sinkronkan status pembayaran langsung ke Midtrans (otomatis tanpa webhook)
router.post('/:id/status', protect, checkPaymentStatus);

// 4. MODE SANDBOX: simulasi lunas tanpa Midtrans (ditolak bila sandbox mati)
router.post('/:id/simulate', protect, simulatePayment);

module.exports = router;
