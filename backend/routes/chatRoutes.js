const express = require('express');
const router = express.Router();
const { getContacts, getMessages, sendMessage, getChatProfile } = require('../controllers/chatController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.use(protect);

router.get('/contacts', getContacts);
router.get('/messages/:otherUserId', getMessages);
router.post('/messages', sendMessage);
router.get('/profile/:userId', getChatProfile);

// Upload gambar untuk chat — terbuka bagi SEMUA role yang login (customer,
// inspektor, admin). Sebelumnya customer memakai /inspections/upload yang
// hanya untuk inspektor/admin sehingga kirim foto selalu ditolak (403).
router.post('/upload', upload.single('inspection_image'), upload.compressImage, (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
  res.json({ message: 'File uploaded successfully', filePath: `/uploads/${req.file.filename}` });
});

module.exports = router;
