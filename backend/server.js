const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');
const http = require('http');
const path = require('path');

// Load env vars
dotenv.config();

const app = express();
app.set('trust proxy', 1); // di belakang Nginx: pakai IP asli pengunjung dari header X-Forwarded-For
const server = http.createServer(app);
// Socket.IO untuk percakapan waktu nyata (autentikasi JWT + kanal per pengguna).
require('./utils/realtime').init(server);

// Middleware
// Helmet: header keamanan HTTP. Dikonfigurasi agar tidak memblokir
// gambar dari /uploads yang dimuat lintas-origin (frontend :3000 -> backend :5000).
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
}));
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// /uploads dilindungi token (foto inspeksi, Samsat, chat, diagram);
// avatar (avatar-*) tetap publik — lihat middleware/auth.js: protectFile.
const { protectFile } = require('./middleware/auth');
app.use('/uploads', protectFile, express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/master', require('./routes/masterRoutes'));
app.use('/api/bookings', require('./routes/bookingRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/inspections', require('./routes/inspectionRoutes'));
app.use('/api/chat', require('./routes/chatRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/wallet', require('./routes/walletRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/contact', require('./routes/contactRoutes'));
// Mode sandbox (uji coba): status publik, saklar khusus admin
app.use('/api/sandbox', require('./routes/sandboxRoutes'));
app.use('/api/push', require('./routes/pushRoutes'));

// Socket.IO: lihat utils/realtime.js. Pesan dikirim lewat REST lalu
// diteruskan ke pengirim & penerima melalui event "chat:message".

// Root route
app.get('/', (req, res) => {
  res.send('Car Inspector API is running...');
});

app.use(require('./middleware/errorMiddleware'));

const PORT = process.env.PORT || 5000;

server.listen(PORT, async () => {
  console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
  // Jaring pengaman skema: pastikan kolom/tabel migrasi (05–14) ada (idempotent).
  try {
    await require('./utils/ensureSchema')();
  } catch (e) {
    console.error('Gagal memastikan skema:', e.message);
  }
  // (#17) Pengingat jadwal inspeksi otomatis (H-1 & beberapa jam sebelum)
  try {
    require('./utils/reminderScheduler').startReminderScheduler();
  } catch (e) {
    console.error('Gagal memulai reminder scheduler:', e.message);
  }
  // Reminder email chat: kirim bila ada pesan belum dibaca > 1 jam (bukan per pesan)
  try {
    require('./utils/chatReminderScheduler').startChatReminderScheduler();
  } catch (e) {
    console.error('Gagal memulai chat reminder scheduler:', e.message);
  }
  // Batal otomatis booking yang belum dibayar sampai batas waktu pembayaran (2 jam)
  try {
    require('./utils/paymentExpiryScheduler').startPaymentExpiryScheduler();
  } catch (e) {
    console.error('Gagal memulai payment expiry scheduler:', e.message);
  }
  // Batas 24 jam pengisian laporan inspeksi: pengingat 3 jam sebelum & pemberitahuan terlambat
  try {
    require('./utils/inspectionDeadlineScheduler').startInspectionDeadlineScheduler();
  } catch (e) {
    console.error('Gagal memulai inspection deadline scheduler:', e.message);
  }
  // Batas 24 jam penugasan: admin menugaskan & inspektor merespons (tugaskan / alihkan otomatis)
  try {
    require('./utils/penugasanOtomatis').startPenugasanScheduler();
  } catch (e) {
    console.error('Gagal memulai penugasan scheduler:', e.message);
  }
  // Notifikasi push browser: teruskan notifikasi & pesan chat baru (utils/pushScheduler.js)
  try {
    require('./utils/pushScheduler').startPushScheduler();
  } catch (e) {
    console.error('Gagal memulai push scheduler:', e.message);
  }
});
