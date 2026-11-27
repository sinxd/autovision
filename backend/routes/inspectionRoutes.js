const express = require('express');
const router = express.Router();
const { 
    startInspection, updateInspection, 
    completeInspection, getInspectionByBookingId,
    downloadInspectionPDF, verifyInspection, rejectInspection,
    compareInspections, getVinHistory, getBatasWaktu
} = require('../controllers/inspectionController');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { simpanSaatKirim } = require('../utils/rekomendasiHarga');

router.use(protect);

// Routes accessible by customers/all authenticated users
router.get('/compare', compareInspections);
router.get('/booking/:bookingId', getInspectionByBookingId);
router.get('/:id/pdf', downloadInspectionPDF);

// Admin-only: verifikasi / tolak hasil inspeksi
router.post('/:id/verify', authorize('admin'), verifyInspection);
router.post('/:id/reject', authorize('admin'), rejectInspection);

// Routes restricted to inspectors/admins
router.use(authorize('inspector', 'admin'));
 router.get('/vin-history', getVinHistory);
router.post('/:bookingId/start', startInspection);
router.put('/:id', updateInspection);
// Rekomendasi harga dihitung & disimpan dulu sebelum laporan dikirim ke admin
router.post('/:id/complete', simpanSaatKirim, completeInspection);
router.get('/:id/batas-waktu', getBatasWaktu);

// Upload image endpoint
router.post('/upload', upload.single('inspection_image'), upload.compressImage, (req, res) => {
  if (req.file) {
    res.json({
      message: 'File uploaded successfully',
      filePath: `/uploads/${req.file.filename}`
    });
  } else {
    res.status(400).json({ message: 'No file uploaded' });
  }
});

// Upload video (mis. suara mesin saat inspeksi)
router.post('/upload-video', upload.video.single('inspection_video'), (req, res) => {
  if (req.file) {
    res.json({ message: 'Video uploaded', filePath: `/uploads/${req.file.filename}` });
  } else {
    res.status(400).json({ message: 'No video uploaded' });
  }
});

module.exports = router;
