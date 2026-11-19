const multer = require('multer');
const path = require('path');
const fs = require('fs');

// sharp bersifat opsional: bila belum terpasang, kompresi dilewati (fail-safe).
let sharp = null;
try {
  sharp = require('sharp');
} catch (e) {
  console.warn('[upload] paket "sharp" belum terpasang — kompresi gambar dilewati. Jalankan: npm install sharp');
}

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Simpan di memori dulu agar bisa dikompres sebelum ditulis ke disk.
const storage = multer.memoryStorage();

// Hanya terima gambar.
const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Not an image! Please upload only images.'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // terima sampai 10MB sebelum dikompres
});

// Middleware kompresi — dijalankan SETELAH upload.single(...).
// Mengkompres + me-resize gambar lalu menulisnya ke folder uploads,
// dan menetapkan req.file.filename agar handler lama tetap bekerja.
async function compressImage(req, res, next) {
  if (!req.file) return next();

  const filename = `${req.file.fieldname}-${Date.now()}-${Math.round(Math.random() * 1e9)}.jpg`;
  const outPath = path.join(UPLOAD_DIR, filename);

  try {
    if (sharp) {
      await sharp(req.file.buffer)
        .rotate()                                       // hormati orientasi EXIF
        .resize({ width: 1600, withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toFile(outPath);
    } else {
      fs.writeFileSync(outPath, req.file.buffer);       // fallback tanpa kompres
    }
    req.file.filename = filename;
    req.file.path = outPath;
    next();
  } catch (err) {
    // Fail-safe: simpan file asli bila kompresi gagal, jangan sampai upload gagal total.
    try {
      fs.writeFileSync(outPath, req.file.buffer);
      req.file.filename = filename;
      req.file.path = outPath;
      next();
    } catch (e2) {
      next(e2);
    }
  }
}

upload.compressImage = compressImage;

const VIDEO_EXT = ['.mp4', '.webm', '.mov', '.m4v', '.3gp', '.mkv', '.ogg'];

// ── Upload VIDEO (mis. suara mesin) — additive, tidak mengganggu upload gambar ──
const videoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    // Ekstensi dibatasi ke format video agar file lain (mis. .html) yang
    // mengaku video/* tidak tersimpan dan tersaji apa adanya dari /uploads.
    const raw = (String(file.originalname).match(/\.[a-zA-Z0-9]+$/) || ['.mp4'])[0].toLowerCase();
    const ext = VIDEO_EXT.includes(raw) ? raw : '.mp4';
    cb(null, `video-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const videoFilter = (req, file, cb) => {
  if (String(file.mimetype).startsWith('video/')) cb(null, true);
  else cb(new Error('Hanya file video yang diizinkan.'), false);
};
upload.video = multer({
  storage: videoStorage,
  fileFilter: videoFilter,
  limits: { fileSize: 50 * 1024 * 1024 }, // maksimal 50MB
});

module.exports = upload;
