const jwt = require('jsonwebtoken');
const db = require('../config/db');

const protect = async (req, res, next) => {
  if (!req.headers.authorization || !req.headers.authorization.startsWith('Bearer')) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  let decoded;
  try {
    const token = req.headers.authorization.split(' ')[1];
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }

  // Token berlaku 30 hari, jadi status akun dicek ulang ke database: akun yang
  // dinonaktifkan/dihapus admin langsung tidak bisa dipakai, dan perubahan role
  // langsung berlaku tanpa menunggu token kedaluwarsa.
  try {
    const [rows] = await db.execute('SELECT role, email, is_active FROM users WHERE id = ?', [decoded.id]);
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Not authorized, user not found' });
    }
    if (!rows[0].is_active) {
      return res.status(401).json({ message: 'Akun Anda dinonaktifkan. Hubungi admin.' });
    }
    req.user = { id: decoded.id, role: rows[0].role, email: rows[0].email };
  } catch (error) {
    console.error('[auth] cek user:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }

  next();
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `User role ${req.user.role} is not authorized to access this route`
      });
    }
    next();
  };
};

// Proteksi file statis /uploads. Foto inspeksi, screenshot Samsat, gambar chat,
// dan gambar diagram hanya bisa diakses dengan token JWT yang valid.
// Token diterima lewat header Authorization ATAU query ?token= (karena tag <img>
// tidak bisa mengirim header). Avatar (avatar-*) dibiarkan publik karena URL-nya
// disimpan absolut di database dan dipakai langsung di banyak tempat.
const protectFile = (req, res, next) => {
  let rel = '';
  try { rel = decodeURIComponent(req.path).replace(/^\/+/, ''); } catch { rel = String(req.path).replace(/^\/+/, ''); }
  if (/^(profiles\/)?avatar-/i.test(rel)) return next(); // avatar publik

  let token = null;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token && req.query && req.query.token) token = String(req.query.token);
  if (!token) return res.status(401).json({ message: 'Not authorized, no token' });

  try {
    jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

module.exports = { protect, authorize, protectFile };
