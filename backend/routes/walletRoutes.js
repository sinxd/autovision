const express = require('express');
const router = express.Router();
const wallet = require('../controllers/walletController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.use(authorize('inspector'));

router.get('/', wallet.getWallet);
router.put('/bank', wallet.updateBank);       // rekening pencairan (wajib sebelum klaim)
router.post('/claim', wallet.requestClaim);

module.exports = router;
