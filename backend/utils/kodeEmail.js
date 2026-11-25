// Kode verifikasi lewat email (26 Nov 2026):
//  - verifikasi dua langkah saat login (setiap pengguna bisa menyalakan/mematikan di Profil;
//    bawaannya aktif, dan mematikannya perlu kode dari email),
//  - kode konfirmasi untuk aksi keuangan inspektor (ajukan pencairan, ganti rekening),
//  - perangkat tepercaya ("ingat perangkat ini 30 hari"),
//  - email peringatan keamanan (login perangkat baru, password/rekening diganti).
//
// Kode 6 digit berlaku 10 menit, maksimal 5 kali salah, dan baru bisa dikirim
// ulang setelah 60 detik. Yang disimpan di database hanya hash SHA-256-nya.
const crypto = require('crypto');
const db = require('../config/db');
const { sendEmail, emailTemplate, linkWeb, rupiahEmail } = require('./sendEmail');
const { formatTanggalJam } = require('./tanggal');

const BERLAKU_MENIT = 10;
const MAKS_PERCOBAAN = 5;
const JEDA_KIRIM_ULANG_DETIK = 60;
const PERANGKAT_HARI = 30;

const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const acak = () => crypto.randomBytes(32).toString('hex');
const hashKode = (challenge, kode) => sha(`${challenge}:${kode}`);
const hashMuatan = (muatan) => (muatan === undefined || muatan === null ? null : sha(JSON.stringify(muatan)));

class KodeError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

// "ivan.agustinus@gmail.com" -> "iv***********@gmail.com"
function samarkanEmail(email) {
  const [nama, domain] = String(email || '').split('@');
  if (!domain) return email;
  return `${nama.slice(0, 2)}${'*'.repeat(Math.max(3, nama.length - 2))}@${domain}`;
}

// Nama perangkat sederhana dari User-Agent, mis. "Chrome di Windows".
function labelPerangkat(ua = '') {
  const s = String(ua);
  const browser = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /SamsungBrowser/.test(s) ? 'Samsung Internet'
    : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'Browser';
  const os = /Windows/.test(s) ? 'Windows' : /Android/.test(s) ? 'Android' : /iPhone|iPad|iPod/.test(s) ? 'iOS'
    : /Mac OS X|Macintosh/.test(s) ? 'macOS' : /Linux/.test(s) ? 'Linux' : 'perangkat tidak dikenal';
  return `${browser} di ${os}`;
}
const ipDari = (req) => String(req?.ip || '').replace(/^::ffff:/, '').slice(0, 45) || null;

// ─── Kode ────────────────────────────────────────────────────────────────

async function bersihkanKedaluwarsa() {
  await db.execute('DELETE FROM verification_codes WHERE expires_at < NOW() - INTERVAL 1 DAY');
  await db.execute('DELETE FROM trusted_devices WHERE expires_at < NOW()');
}

/**
 * Membuat kode baru untuk user & tujuan tertentu dan mengembalikan { kode, challenge }.
 * Kode lama yang belum dipakai untuk tujuan yang sama dinonaktifkan.
 * pakaiUlang: bila kode terakhir baru dikirim (< 60 detik), kembalikan challenge-nya
 * tanpa kode baru ({ kode: null }) — mis. pengguna menekan Masuk dua kali.
 */
async function buatKode(userId, tujuan, { muatan, pakaiUlang = false } = {}) {
  const [[terakhir]] = await db.execute(
    `SELECT challenge, payload_hash, TIMESTAMPDIFF(SECOND, created_at, NOW()) AS umur FROM verification_codes
      WHERE user_id = ? AND purpose = ? AND used_at IS NULL AND expires_at > NOW() ORDER BY id DESC LIMIT 1`,
    [userId, tujuan]
  );
  if (terakhir && terakhir.umur < JEDA_KIRIM_ULANG_DETIK) {
    if (pakaiUlang) return { kode: null, challenge: terakhir.challenge };
    const tunggu = JEDA_KIRIM_ULANG_DETIK - terakhir.umur;
    throw new KodeError(429, `Kode baru saja dikirim. Tunggu ${tunggu} detik untuk mengirim ulang.`, { tunggu_detik: tunggu });
  }
  await bersihkanKedaluwarsa().catch(() => {});
  await db.execute(
    'UPDATE verification_codes SET used_at = NOW() WHERE user_id = ? AND purpose = ? AND used_at IS NULL',
    [userId, tujuan]
  );
  const kode = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const challenge = acak();
  await db.execute(
    `INSERT INTO verification_codes (user_id, purpose, challenge, code_hash, payload_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, NOW() + INTERVAL ${BERLAKU_MENIT} MINUTE)`,
    [userId, tujuan, challenge, hashKode(challenge, kode), hashMuatan(muatan)]
  );
  return { kode, challenge };
}

/** Membuat kode baru dengan challenge yang sama (kirim ulang kode login). */
async function perbaruiKode(challenge) {
  const [[row]] = await db.execute(
    `SELECT id, user_id, purpose, TIMESTAMPDIFF(SECOND, created_at, NOW()) AS umur
       FROM verification_codes WHERE challenge = ? AND used_at IS NULL AND created_at > NOW() - INTERVAL 30 MINUTE`,
    [String(challenge || '')]
  );
  if (!row) throw new KodeError(400, 'Sesi verifikasi sudah berakhir. Silakan login ulang.', { sesi_berakhir: true });
  if (row.umur < JEDA_KIRIM_ULANG_DETIK) {
    const tunggu = JEDA_KIRIM_ULANG_DETIK - row.umur;
    throw new KodeError(429, `Kode baru saja dikirim. Tunggu ${tunggu} detik untuk mengirim ulang.`, { tunggu_detik: tunggu });
  }
  const kode = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await db.execute(
    `UPDATE verification_codes SET code_hash = ?, attempts = 0, created_at = NOW(),
       expires_at = NOW() + INTERVAL ${BERLAKU_MENIT} MINUTE WHERE id = ?`,
    [hashKode(challenge, kode), row.id]
  );
  return { kode, userId: row.user_id, tujuan: row.purpose };
}

/**
 * Memeriksa kode. Untuk login dicari dari challenge; untuk aksi lain dari
 * user + tujuan + muatan (agar kode untuk Rp 100.000 tidak bisa dipakai untuk nominal lain).
 * Mengembalikan user_id bila benar; melempar KodeError bila salah.
 */
async function cekKode({ challenge, userId, tujuan, kode, muatan }) {
  const kodeBersih = String(kode || '').replace(/\D/g, '');
  if (kodeBersih.length !== 6) throw new KodeError(400, 'Masukkan 6 digit kode dari email.');
  const [rows] = challenge
    ? await db.execute(
        `SELECT *, (expires_at < NOW()) AS kedaluwarsa FROM verification_codes WHERE challenge = ? AND used_at IS NULL`,
        [String(challenge)])
    : await db.execute(
        `SELECT *, (expires_at < NOW()) AS kedaluwarsa FROM verification_codes
          WHERE user_id = ? AND purpose = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1`,
        [userId, tujuan]);
  const row = rows[0];
  if (!row) throw new KodeError(400, 'Kode tidak ditemukan. Minta kode baru.', { kode_habis: true });
  if (row.kedaluwarsa) throw new KodeError(400, 'Kode sudah kedaluwarsa. Minta kode baru.', { kode_habis: true });
  if (row.attempts >= MAKS_PERCOBAAN) throw new KodeError(429, 'Terlalu banyak percobaan salah. Minta kode baru.', { kode_habis: true });
  if (!challenge && row.payload_hash !== hashMuatan(muatan)) {
    throw new KodeError(400, 'Data berubah sejak kode dikirim. Minta kode baru.', { kode_habis: true });
  }
  const cocok = crypto.timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(hashKode(row.challenge, kodeBersih)));
  if (!cocok) {
    await db.execute('UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?', [row.id]);
    const sisa = MAKS_PERCOBAAN - row.attempts - 1;
    throw new KodeError(400, sisa > 0 ? `Kode salah. Sisa ${sisa} percobaan.` : 'Kode salah. Minta kode baru.', { kode_habis: sisa <= 0 });
  }
  const [upd] = await db.execute('UPDATE verification_codes SET used_at = NOW() WHERE id = ? AND used_at IS NULL', [row.id]);
  if (upd.affectedRows === 0) throw new KodeError(400, 'Kode sudah dipakai. Minta kode baru.', { kode_habis: true });
  return { userId: row.user_id, tujuan: row.purpose };
}

// ─── Email kode ──────────────────────────────────────────────────────────

const JUDUL_KODE = {
  login: { subjek: 'Kode Verifikasi Login', judul: 'Kode Verifikasi Login', aksi: 'masuk ke akun AutoVision Anda' },
  pencairan: { subjek: 'Kode Konfirmasi Pencairan Saldo', judul: 'Konfirmasi Pencairan Saldo', aksi: 'mengajukan pencairan saldo' },
  rekening: { subjek: 'Kode Konfirmasi Perubahan Rekening', judul: 'Konfirmasi Perubahan Rekening', aksi: 'mengubah rekening pencairan' },
  '2fa': { subjek: 'Kode Konfirmasi Menonaktifkan Verifikasi Dua Langkah', judul: 'Nonaktifkan Verifikasi Dua Langkah', aksi: 'menonaktifkan verifikasi dua langkah' },
};

async function kirimEmailKode(user, tujuan, kode, { info = [], req } = {}) {
  const t = JUDUL_KODE[tujuan];
  return sendEmail({
    to: user.email,
    subject: `${t.subjek} — AutoVision`,
    html: emailTemplate({
      title: t.judul,
      name: user.name,
      lines: [`Gunakan kode berikut untuk ${t.aksi}:`],
      kode,
      info: [
        ...info,
        ['Berlaku sampai', formatTanggalJam(new Date(Date.now() + BERLAKU_MENIT * 60000))],
        ...(req ? [['Perangkat', labelPerangkat(req.headers['user-agent'])]] : []),
      ],
      afterLines: [
        `Kode berlaku ${BERLAKU_MENIT} menit dan hanya bisa dipakai sekali. Jangan berikan kode ini kepada siapa pun, termasuk pihak yang mengaku dari AutoVision.`,
        'Bila Anda tidak sedang melakukan ini, abaikan email ini dan segera ganti password akun Anda.',
      ],
    }),
  });
}

// ─── Perangkat tepercaya ─────────────────────────────────────────────────

async function perangkatTepercaya(userId, token) {
  if (!token) return false;
  const [rows] = await db.execute(
    'SELECT id FROM trusted_devices WHERE user_id = ? AND token_hash = ? AND expires_at > NOW()',
    [userId, sha(token)]
  );
  if (!rows.length) return false;
  await db.execute('UPDATE trusted_devices SET last_used_at = NOW() WHERE id = ?', [rows[0].id]);
  return true;
}

async function ingatPerangkat(userId, req) {
  const token = acak();
  await db.execute(
    `INSERT INTO trusted_devices (user_id, token_hash, device_label, ip_address, expires_at, last_used_at)
     VALUES (?, ?, ?, ?, NOW() + INTERVAL ${PERANGKAT_HARI} DAY, NOW())`,
    [userId, sha(token), labelPerangkat(req.headers['user-agent']), ipDari(req)]
  );
  return token;
}

// Dipanggil saat password diganti/direset: semua perangkat wajib verifikasi ulang.
async function lupakanSemuaPerangkat(userId) {
  await db.execute('DELETE FROM trusted_devices WHERE user_id = ?', [userId]);
}

// ─── Email peringatan keamanan ───────────────────────────────────────────

async function emailKeamanan(user, judul, lines, info, req) {
  if (!user?.email) return;
  try {
    await sendEmail({
      to: user.email,
      subject: `${judul} — AutoVision`,
      html: emailTemplate({
        title: judul,
        name: user.name,
        lines,
        info: [
          ['Waktu', formatTanggalJam(new Date())],
          ...(req ? [['Perangkat', labelPerangkat(req.headers['user-agent'])], ['Alamat IP', ipDari(req) || '-']] : []),
          ...info,
        ],
        afterLines: ['Bila ini bukan Anda, segera ganti password melalui menu Lupa password dan hubungi tim AutoVision.'],
        button: { label: 'Buka AutoVision', url: linkWeb('/login') },
      }),
    });
  } catch (e) {
    console.error('[keamanan] email:', e.message);
  }
}

const peringatanLoginBaru = (user, req) => emailKeamanan(user, 'Login dari Perangkat Baru',
  ['Akun AutoVision Anda baru saja masuk dari perangkat yang belum pernah dipakai sebelumnya.'], [], req);

const peringatanPasswordDiganti = (user, req, lewatReset = false) => emailKeamanan(user, 'Password Akun Diganti',
  [lewatReset
    ? 'Password akun AutoVision Anda baru saja diatur ulang melalui tautan Lupa password.'
    : 'Password akun AutoVision Anda baru saja diganti dari halaman Profil.',
   'Demi keamanan, semua perangkat yang sebelumnya diingat perlu verifikasi kode lagi saat login berikutnya.'], [], req);

const samarkanRekening = (no) => {
  const s = String(no || '');
  return s.length > 4 ? `${'•'.repeat(s.length - 4)}${s.slice(-4)}` : s;
};
const peringatanRekeningDiganti = (user, rek, req) => emailKeamanan(user, 'Rekening Pencairan Diganti',
  ['Rekening pencairan saldo pada akun inspektor Anda baru saja diganti. Pencairan berikutnya akan ditransfer ke rekening ini.'],
  [['Rekening baru', `${rek.bank_name} ${samarkanRekening(rek.bank_account_number)} a.n. ${rek.bank_account_name}`]], req);

const peringatan2FA = (user, aktif, req) => emailKeamanan(user,
  aktif ? 'Verifikasi Dua Langkah Diaktifkan' : 'Verifikasi Dua Langkah Dinonaktifkan',
  [aktif
    ? 'Verifikasi dua langkah pada akun AutoVision Anda telah diaktifkan. Login dari perangkat baru akan meminta kode dari email.'
    : 'Verifikasi dua langkah pada akun AutoVision Anda telah dinonaktifkan. Login kini cukup dengan email dan password.'], [], req);

module.exports = {
  BERLAKU_MENIT, KodeError, peringatan2FA,
  samarkanEmail, samarkanRekening, labelPerangkat, rupiahEmail,
  buatKode, perbaruiKode, cekKode, kirimEmailKode,
  perangkatTepercaya, ingatPerangkat, lupakanSemuaPerangkat,
  peringatanLoginBaru, peringatanPasswordDiganti, peringatanRekeningDiganti,
};
