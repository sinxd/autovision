const db = require('../config/db');

// Mencatat aktivitas (audit trail). Bersifat FAIL-SAFE: bila pencatatan
// gagal (mis. tabel belum dibuat), tidak mengganggu aksi utama.
async function logActivity(userId, action, detail = '') {
  try {
    await db.execute(
      'INSERT INTO activity_logs (user_id, action, detail) VALUES (?, ?, ?)',
      [userId || null, action, String(detail).slice(0, 1000)]
    );
  } catch (e) {
    console.error('[activityLog] gagal mencatat:', e.message);
  }
}

module.exports = { logActivity };
