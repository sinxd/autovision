const db = require('../config/db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const generateToken = require('../utils/generateToken');
const { sendEmail, emailTemplate, linkWeb } = require('../utils/sendEmail');
const { cekPassword } = require('../utils/password');
const { cekTelepon } = require('../utils/telepon');
const kodeEmail = require('../utils/kodeEmail');
const { sandboxUntuk } = require('../utils/sandbox');

// Data akun yang dikirim ke browser setelah login berhasil.
const dataLogin = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  phone: user.phone,
  token: generateToken(user.id, user.role, user.email),
});

// Google OAuth verifier (fail-safe: kalau library belum diinstall, fitur login
// Google dinonaktifkan tanpa membuat server crash)
let OAuth2Client = null;
try {
  ({ OAuth2Client } = require('google-auth-library'));
} catch (e) {
  console.warn('[google] Paket "google-auth-library" belum terinstall. Jalankan: npm install google-auth-library');
}

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
// Email "Selamat Datang" (permintaan 20 Nov 2026): dikirim setelah email berhasil diverifikasi
// (daftar dengan email) atau saat akun baru dibuat lewat login Google. Gagal kirim tidak
// menggagalkan proses login/verifikasi.
async function kirimEmailSelamatDatang(user, caraMasuk) {
  try {
    await sendEmail({
      to: user.email,
      subject: 'Selamat Datang di AutoVision',
      html: emailTemplate({
        title: 'Selamat Datang di AutoVision',
        name: user.name,
        lines: [
          'Terima kasih telah bergabung. Akun AutoVision Anda sudah aktif dan siap digunakan.',
          'Melalui AutoVision, Anda dapat memesan inspeksi mobil maupun motor bekas, membayar secara online, lalu '
            + 'menerima laporan kondisi kendaraan lengkap dengan foto dan video langsung di website.',
        ],
        info: [['Email akun', user.email], ['Masuk dengan', caraMasuk]],
        button: { label: 'Pesan Inspeksi Pertama', url: linkWeb('/customer/booking/new') },
        afterLines: ['Jika ada pertanyaan, hubungi kami melalui halaman Kontak Kami di website AutoVision.'],
        footerNote: 'Email ini dikirim karena alamat email Anda baru saja didaftarkan di AutoVision.',
      }),
    });
  } catch (e) {
    console.error('[email] selamat datang gagal:', e.message);
  }
}

const registerUser = async (req, res) => {
  const { name, email, password, phone } = req.body;

  const salahPassword = cekPassword(password);
  if (salahPassword) return res.status(400).json({ message: salahPassword });
  const telepon = cekTelepon(phone, true);
  if (telepon.pesan) return res.status(400).json({ message: telepon.pesan });

  try {
    // Check if user exists
    const [existingUsers] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Buat token verifikasi email
    const verificationToken = crypto.randomBytes(32).toString('hex');

    // Create user (BELUM terverifikasi)
    const [result] = await db.execute(
      'INSERT INTO users (name, email, password, phone, role, is_verified, verification_token) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name, email, hashedPassword, telepon.nomor, 'customer', 0, verificationToken]
    );

    const userId = result.insertId;

    // Kirim email verifikasi (fail-safe)
    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const verifyLink = `${baseUrl}/verify-email?token=${verificationToken}`;
    let emailSent = false;
    try {
      emailSent = await sendEmail({
        to: email,
        subject: 'Verifikasi Email Anda — AutoVision',
        html: emailTemplate({
          title: 'Verifikasi Email Anda',
          name,
          lines: [
            'Terima kasih telah mendaftar di AutoVision.',
            'Klik tombol di bawah ini untuk mengaktifkan akun Anda:',
          ],
          button: { label: 'Verifikasi Email', url: verifyLink, showLink: true },
          footerNote: 'Jika Anda tidak mendaftar di AutoVision, abaikan email ini.',
        }),
      });
    } catch (e) {
      console.error('[email] register verification:', e.message);
    }

    // Catatan: TIDAK mengirim token login di sini — user harus verifikasi dulu
    res.status(201).json({
      message: emailSent
        ? 'Registrasi berhasil! Silakan cek email Anda untuk memverifikasi akun sebelum login.'
        : 'Registrasi berhasil! Namun email verifikasi gagal dikirim — silakan hubungi admin atau gunakan tautan verifikasi manual.',
      emailSent,
      requiresVerification: true,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Auth user & get token
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
    const user = users[0];

    if (user && (await bcrypt.compare(password, user.password))) {
      if (!user.is_active) {
        return res.status(401).json({ message: 'Account is deactivated' });
      }

      // Tolak login jika email belum diverifikasi
      if (user.is_verified === 0) {
        return res.status(403).json({
          message: 'Email Anda belum diverifikasi. Silakan cek email untuk tautan verifikasi.',
          needVerification: true,
          email: user.email,
        });
      }

      // Verifikasi dua langkah (bila diaktifkan pengguna di Profil): perangkat yang
      // belum diingat wajib memasukkan kode 6 digit yang dikirim ke email.
      // Saat mode sandbox menyala, kode dilewati untuk akun penguji (lihat utils/sandbox.js).
      if (Number(user.two_factor_enabled) === 1
          && !(await sandboxUntuk(user.id))
          && !(await kodeEmail.perangkatTepercaya(user.id, req.body.device_token))) {
        const { kode, challenge } = await kodeEmail.buatKode(user.id, 'login', { pakaiUlang: true });
        if (kode) await kodeEmail.kirimEmailKode(user, 'login', kode, { req });
        return res.status(428).json({
          butuh_otp: true,
          challenge,
          email: kodeEmail.samarkanEmail(user.email),
          berlaku_menit: kodeEmail.BERLAKU_MENIT,
          message: kode
            ? `Kode verifikasi telah dikirim ke ${kodeEmail.samarkanEmail(user.email)}.`
            : `Kode verifikasi sudah dikirim ke ${kodeEmail.samarkanEmail(user.email)}. Periksa email Anda.`,
        });
      }

      res.json(dataLogin(user));
    } else {
      res.status(401).json({ message: 'Email atau password salah' });
    }
  } catch (error) {
    if (error instanceof kodeEmail.KodeError) {
      return res.status(error.status).json({ message: error.message, ...error.extra });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Langkah kedua login: periksa kode dari email
// @route   POST /api/auth/login/verifikasi
// @access  Public
const verifikasiLogin = async (req, res) => {
  try {
    const { challenge, kode, ingat_perangkat } = req.body;
    if (!challenge) return res.status(400).json({ message: 'Sesi verifikasi tidak valid. Silakan login ulang.', sesi_berakhir: true });
    const hasil = await kodeEmail.cekKode({ challenge, kode });
    if (hasil.tujuan !== 'login') return res.status(400).json({ message: 'Kode tidak valid.' });
    const [[user]] = await db.execute('SELECT * FROM users WHERE id = ?', [hasil.userId]);
    if (!user || !user.is_active) return res.status(401).json({ message: 'Account is deactivated' });

    const balasan = dataLogin(user);
    if (ingat_perangkat) balasan.device_token = await kodeEmail.ingatPerangkat(user.id, req);
    res.json(balasan);
    // Perangkat ini baru lolos verifikasi -> kabari pemilik akun (tidak ditunggu).
    kodeEmail.peringatanLoginBaru(user, req).catch(() => {});
  } catch (error) {
    if (error instanceof kodeEmail.KodeError) {
      return res.status(error.status).json({ message: error.message, ...error.extra });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Menyalakan / mematikan verifikasi dua langkah akun sendiri
// @route   PUT /api/auth/dua-langkah  { aktif }
// @access  Private (mematikan perlu kode dari email, lihat routes/authRoutes.js)
const aturDuaLangkah = async (req, res) => {
  try {
    const aktif = req.body.aktif ? 1 : 0;
    await db.execute('UPDATE users SET two_factor_enabled = ? WHERE id = ?', [aktif, req.user.id]);
    res.json({
      two_factor_enabled: aktif,
      message: aktif ? 'Verifikasi dua langkah diaktifkan.' : 'Verifikasi dua langkah dinonaktifkan.',
    });
    // Menyalakan: email pemberitahuan di sini. Mematikan: dikirim oleh middleware kode setelah berhasil.
    if (aktif) {
      const [[u]] = await db.execute('SELECT id, name, email FROM users WHERE id = ?', [req.user.id]);
      kodeEmail.peringatan2FA(u, true, req).catch(() => {});
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Kirim ulang kode login
// @route   POST /api/auth/login/kirim-ulang
// @access  Public
const kirimUlangKodeLogin = async (req, res) => {
  try {
    const { kode, userId, tujuan } = await kodeEmail.perbaruiKode(req.body.challenge);
    if (tujuan !== 'login') return res.status(400).json({ message: 'Sesi verifikasi tidak valid.' });
    const [[user]] = await db.execute('SELECT id, name, email FROM users WHERE id = ?', [userId]);
    await kodeEmail.kirimEmailKode(user, 'login', kode, { req });
    res.json({ message: `Kode baru telah dikirim ke ${kodeEmail.samarkanEmail(user.email)}.` });
  } catch (error) {
    if (error instanceof kodeEmail.KodeError) {
      return res.status(error.status).json({ message: error.message, ...error.extra });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get user profile
// @route   GET /api/auth/profile
// @access  Private
const getUserProfile = async (req, res) => {
  try {
    const [users] = await db.execute(
      'SELECT id, name, email, role, phone, avatar, is_active, two_factor_enabled FROM users WHERE id = ?',
      [req.user.id]
    );
    const user = users[0];

    if (user) {
      res.json(user);
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
const updateUserProfile = async (req, res) => {
  const { name, phone, avatar } = req.body;
  const userId = req.user.id;

  if (!name) {
    return res.status(400).json({ message: 'Name is required' });
  }
  const telepon = cekTelepon(phone);
  if (telepon.pesan) return res.status(400).json({ message: telepon.pesan });

  try {
    console.log("Updating profile for user:", userId, { name, phone });
    
    const [result] = await db.execute(
      'UPDATE users SET name = ?, phone = ?, avatar = ? WHERE id = ?',
      [name, telepon.nomor, avatar || null, userId]
    );

    if (result.affectedRows === 0) {
        return res.status(404).json({ message: 'User not found' });
    }

    const [updatedUsers] = await db.execute(
      'SELECT id, name, email, role, phone, avatar FROM users WHERE id = ?',
      [userId]
    );

    res.json(updatedUsers[0]);
  } catch (error) {
    console.error("Update Profile Error:", error);
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
};

// @desc    Update user password
// @route   PUT /api/auth/password
// @access  Private
const updateUserPassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const userId = req.user.id;

  const salahPassword = cekPassword(newPassword);
  if (salahPassword) return res.status(400).json({ message: salahPassword });

  try {
    const [users] = await db.execute('SELECT password FROM users WHERE id = ?', [userId]);
    const user = users[0];

    if (user && (await bcrypt.compare(currentPassword, user.password))) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(newPassword, salt);

      await db.execute('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, userId]);
      // Semua perangkat yang diingat wajib verifikasi ulang + email peringatan.
      await kodeEmail.lupakanSemuaPerangkat(userId);
      res.json({ message: 'Password updated successfully' });
      const [[u]] = await db.execute('SELECT id, name, email FROM users WHERE id = ?', [userId]);
      kodeEmail.peringatanPasswordDiganti(u, req).catch(() => {});
    } else {
      res.status(401).json({ message: 'Invalid current password' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get user by ID
// @route   GET /api/auth/users/:id
// @access  Private
const getUserById = async (req, res) => {
  try {
    const [users] = await db.execute(
      'SELECT id, name, email, role, avatar FROM users WHERE id = ?',
      [req.params.id]
    );
    if (users.length > 0) {
      res.json(users[0]);
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ... existing functions ...

// @desc    Forgot Password - Generate reset token
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res) => {
  const { email } = req.body;

  try {
    const [users] = await db.execute('SELECT id, name FROM users WHERE email = ?', [email]);

    // Demi keamanan, jawab sukses walau email tidak terdaftar
    // (mencegah orang menebak email mana yang punya akun)
    if (users.length === 0) {
      return res.json({ message: 'Jika email terdaftar, tautan reset telah dikirim.' });
    }

    const user = users[0];

    // Generate token
    const token = crypto.randomBytes(20).toString('hex');
    const expires = new Date(Date.now() + 3600000); // 1 jam

    // Simpan ke tabel password_resets
    await db.execute(
      'INSERT INTO password_resets (email, token, expires_at) VALUES (?, ?, ?)',
      [email, token, expires]
    );

    // Kirim email berisi tautan reset
    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const resetLink = `${baseUrl}/reset-password?token=${token}`;
    try {
      await sendEmail({
        to: email,
        subject: 'Reset Kata Sandi — AutoVision',
        html: emailTemplate({
          title: 'Permintaan Reset Kata Sandi',
          name: user.name,
          lines: [
            'Kami menerima permintaan untuk mereset kata sandi akun Anda.',
            'Klik tombol di bawah ini untuk membuat kata sandi baru:',
          ],
          button: { label: 'Reset Kata Sandi', url: resetLink, showLink: true },
          afterLines: ['Tautan ini berlaku selama 1 jam.'],
          footerNote: 'Jika Anda tidak meminta reset kata sandi, abaikan email ini — kata sandi Anda tetap aman.',
        }),
      });
    } catch (e) {
      console.error('[email] forgotPassword:', e.message);
    }

    res.json({ message: 'Jika email terdaftar, tautan reset telah dikirim.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Reset Password
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res) => {
  const { token, password } = req.body;

  if (!token) return res.status(400).json({ message: 'Invalid or expired token' });
  const salahPassword = cekPassword(password);
  if (salahPassword) return res.status(400).json({ message: salahPassword });

  try {
    const [resets] = await db.execute(
      'SELECT * FROM password_resets WHERE token = ? AND expires_at > NOW()',
      [token]
    );

    if (resets.length === 0) {
      return res.status(400).json({ message: 'Invalid or expired token' });
    }

    const email = resets[0].email;

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Update user password
    await db.execute('UPDATE users SET password = ? WHERE email = ?', [hashedPassword, email]);

    // Delete the token
    await db.execute('DELETE FROM password_resets WHERE email = ?', [email]);

    // Semua perangkat yang diingat wajib verifikasi ulang + email peringatan.
    const [[u]] = await db.execute('SELECT id, name, email FROM users WHERE email = ?', [email]);
    if (u) await kodeEmail.lupakanSemuaPerangkat(u.id);
    res.json({ message: 'Password has been reset successfully' });
    if (u) kodeEmail.peringatanPasswordDiganti(u, req, true).catch(() => {});
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Login / Register via Google (Google Identity Services)
// @route   POST /api/auth/google
// @access  Public
const googleLogin = async (req, res) => {
  const { credential } = req.body; // ID token (JWT) dari tombol Google di frontend

  if (!OAuth2Client) {
    return res.status(503).json({ message: 'Login Google belum dikonfigurasi di server.' });
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(503).json({ message: 'GOOGLE_CLIENT_ID belum diatur di server.' });
  }
  if (!credential) {
    return res.status(400).json({ message: 'Kredensial Google tidak ditemukan.' });
  }

  try {
    // 1. Verifikasi ID token ke Google
    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const email = payload.email;
    const name = payload.name || email.split('@')[0];
    const avatar = payload.picture || null;

    if (!email) {
      return res.status(400).json({ message: 'Email Google tidak tersedia.' });
    }
    // Hanya email yang sudah diverifikasi Google yang boleh dipakai untuk masuk
    // (mencegah pengambilalihan akun lewat email yang belum terbukti miliknya).
    if (payload.email_verified === false) {
      return res.status(401).json({ message: 'Email Google Anda belum terverifikasi.' });
    }

    // 2. Cari user; kalau belum ada, buat akun customer baru
    const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
    let user = users[0];

    if (!user) {
      // Password acak (tidak dipakai untuk login Google, tapi kolom NOT NULL)
      const randomPass = await bcrypt.hash(`google-${Date.now()}-${Math.random()}`, 10);
      const [result] = await db.execute(
        // Email sudah diverifikasi Google, jadi akun langsung terverifikasi.
        'INSERT INTO users (name, email, password, role, avatar, is_verified) VALUES (?, ?, ?, ?, ?, 1)',
        [name, email, randomPass, 'customer', avatar]
      );
      const [newUsers] = await db.execute('SELECT * FROM users WHERE id = ?', [result.insertId]);
      user = newUsers[0];
      kirimEmailSelamatDatang(user, 'Akun Google');   // tidak ditunggu agar login tetap cepat
    }

    if (!user.is_active) {
      return res.status(401).json({ message: 'Akun Anda dinonaktifkan.' });
    }
    // Akun lama yang mendaftar manual tapi belum klik tautan verifikasi:
    // login Google membuktikan kepemilikan email, jadi tandai terverifikasi.
    if (user.is_verified === 0) {
      await db.execute('UPDATE users SET is_verified = 1, verification_token = NULL WHERE id = ?', [user.id]);
    }

    // 3. Balas dengan token aplikasi (sama seperti login biasa)
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      phone: user.phone,
      token: generateToken(user.id, user.role, user.email),
    });
  } catch (error) {
    console.error('[google] login error:', error.message);
    res.status(401).json({ message: 'Verifikasi Google gagal. Coba lagi.' });
  }
};

// @desc    Verify email via token
// @route   GET /api/auth/verify-email?token=...
// @access  Public
const verifyEmail = async (req, res) => {
  const { token } = req.query;
  if (!token) return res.status(400).json({ message: 'Token verifikasi tidak ditemukan.' });

  try {
    const [users] = await db.execute('SELECT * FROM users WHERE verification_token = ?', [token]);
    if (users.length === 0) {
      return res.status(400).json({ message: 'Tautan verifikasi tidak valid atau sudah digunakan.' });
    }

    const user = users[0];
    await db.execute(
      'UPDATE users SET is_verified = 1, verification_token = NULL WHERE id = ?',
      [user.id]
    );
    if (user.role === 'customer') kirimEmailSelamatDatang(user, 'Email dan password');

    // Langsung login: kembalikan token agar user tidak perlu login ulang
    res.json({
      message: 'Email berhasil diverifikasi!',
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      phone: user.phone,
      token: generateToken(user.id, user.role, user.email),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Resend verification email
// @route   POST /api/auth/resend-verification
// @access  Public
const resendVerification = async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: 'Email wajib diisi.' });

  try {
    const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
    const user = users[0];

    // Demi keamanan, balas sukses walau email tidak ada / sudah terverifikasi
    if (!user || user.is_verified === 1) {
      return res.json({ message: 'Jika email terdaftar dan belum terverifikasi, tautan baru telah dikirim.' });
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    await db.execute('UPDATE users SET verification_token = ? WHERE id = ?', [verificationToken, user.id]);

    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const verifyLink = `${baseUrl}/verify-email?token=${verificationToken}`;
    try {
      await sendEmail({
        to: email,
        subject: 'Verifikasi Email Anda — AutoVision',
        html: emailTemplate({
          title: 'Verifikasi Email Anda',
          name: user.name,
          lines: ['Berikut tautan baru untuk memverifikasi akun Anda:'],
          button: { label: 'Verifikasi Email', url: verifyLink, showLink: true },
        }),
      });
    } catch (e) {
      console.error('[email] resend verification:', e.message);
    }

    res.json({ message: 'Jika email terdaftar dan belum terverifikasi, tautan baru telah dikirim.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Login / Register via Facebook
// @route   POST /api/auth/facebook
// @access  Public
const facebookLogin = async (req, res) => {
  const { accessToken } = req.body; // access token dari FB SDK di frontend

  const APP_ID = process.env.FACEBOOK_APP_ID;
  const APP_SECRET = process.env.FACEBOOK_APP_SECRET;

  if (!APP_ID || !APP_SECRET) {
    return res.status(503).json({ message: 'Login Facebook belum dikonfigurasi di server.' });
  }
  if (!accessToken) {
    return res.status(400).json({ message: 'Token Facebook tidak ditemukan.' });
  }

  try {
    // 1. Verifikasi bahwa token memang milik aplikasi kita (debug_token)
    const appToken = `${APP_ID}|${APP_SECRET}`;
    const debugUrl = `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`;
    const debugRes = await fetch(debugUrl);
    const debugData = await debugRes.json();

    if (!debugData.data || !debugData.data.is_valid || String(debugData.data.app_id) !== String(APP_ID)) {
      return res.status(401).json({ message: 'Token Facebook tidak valid.' });
    }

    // 2. Ambil profil pengguna
    const meUrl = `https://graph.facebook.com/me?fields=id,name,email,picture&access_token=${encodeURIComponent(accessToken)}`;
    const meRes = await fetch(meUrl);
    const profile = await meRes.json();

    // Sebagian akun FB tidak membagikan email -> pakai email pengganti berbasis id
    const email = profile.email || `fb_${profile.id}@facebook.local`;
    const name = profile.name || `Pengguna Facebook`;
    const avatar = profile.picture?.data?.url || null;

    // 3. Cari user; kalau belum ada, buat akun customer baru
    const [users] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
    let user = users[0];

    if (!user) {
      const randomPass = await bcrypt.hash(`facebook-${Date.now()}-${Math.random()}`, 10);
      const [result] = await db.execute(
        'INSERT INTO users (name, email, password, role, avatar, is_verified) VALUES (?, ?, ?, ?, ?, ?)',
        [name, email, randomPass, 'customer', avatar, 1]
      );
      const [newUsers] = await db.execute('SELECT * FROM users WHERE id = ?', [result.insertId]);
      user = newUsers[0];
    }

    if (!user.is_active) {
      return res.status(401).json({ message: 'Akun Anda dinonaktifkan.' });
    }

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      phone: user.phone,
      token: generateToken(user.id, user.role, user.email),
    });
  } catch (error) {
    console.error('[facebook] login error:', error.message);
    res.status(401).json({ message: 'Verifikasi Facebook gagal. Coba lagi.' });
  }
};

module.exports = { 
  registerUser, loginUser, getUserProfile, 
  updateUserProfile, updateUserPassword, getUserById,
  forgotPassword, resetPassword, googleLogin,
  verifyEmail, resendVerification, facebookLogin,
  verifikasiLogin, kirimUlangKodeLogin, aturDuaLangkah,
};
