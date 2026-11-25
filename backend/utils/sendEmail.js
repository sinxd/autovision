// Require nodemailer secara aman: jika belum di-install, fitur email
// dinonaktifkan tanpa membuat server crash.
const path = require('path');
const fs = require('fs');
let nodemailer = null;
try {
  nodemailer = require('nodemailer');
} catch (e) {
  console.warn('[email] Paket "nodemailer" belum terinstall. Jalankan: npm install nodemailer');
}

/**
 * Kirim email via SMTP (konfigurasi lewat .env).
 * FAIL-SAFE: kalau email belum dikonfigurasi atau gagal terkirim,
 * fungsi ini TIDAK melempar error — hanya mencatat ke console.
 * Tujuannya agar kegagalan email tidak pernah menggagalkan proses utama
 * (booking, verifikasi, dll). Email bersifat tambahan, bukan kritis.
 *
 * @param {Object} opts
 * @param {string} opts.to      - alamat email tujuan
 * @param {string} opts.subject - subjek email
 * @param {string} opts.html    - isi email (HTML)
 * @param {Array}  [opts.attachments] - lampiran nodemailer. Untuk gambar yang
 *        ditampilkan di dalam badan email, isi { filename, path, cid } lalu
 *        rujuk dengan <img src="cid:NAMA_CID"> pada html.
 * @returns {Promise<boolean>}  - true jika terkirim, false jika dilewati/gagal
 */
async function sendEmail({ to, subject, html, attachments }) {
  const { EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS, EMAIL_FROM } = process.env;

  // Kalau konfigurasi email belum lengkap, lewati diam-diam
  if (!EMAIL_HOST || !EMAIL_USER || !EMAIL_PASS) {
    console.log('[email] Konfigurasi email belum diatur di .env — email dilewati.');
    return false;
  }

  // Kalau nodemailer belum terinstall, lewati
  if (!nodemailer) {
    console.log('[email] nodemailer belum terinstall — email dilewati.');
    return false;
  }

  if (!to) {
    console.log('[email] Alamat tujuan kosong — email dilewati.');
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: EMAIL_HOST,
      port: Number(EMAIL_PORT) || 587,
      secure: Number(EMAIL_PORT) === 465, // true untuk port 465, false untuk 587
      auth: {
        user: EMAIL_USER,
        pass: EMAIL_PASS,
      },
    });

    // Logo, avatar, dan ikon email dilampirkan sebagai gambar inline (CID), karena
    // banyak aplikasi email memblokir gambar dari URL luar / data URI.
    const lampiran = Array.isArray(attachments) ? [...attachments] : [];
    for (const [cid, berkas] of Object.entries(ASET_EMAIL)) {
      const lokasi = path.join(ASET_DIR, berkas);
      if (String(html || '').includes(`cid:${cid}`) && fs.existsSync(lokasi)) {
        lampiran.push({ filename: berkas, path: lokasi, cid, contentDisposition: 'inline' });
      }
    }

    await transporter.sendMail({
      from: EMAIL_FROM || `"AutoVision" <${EMAIL_USER}>`,
      to,
      subject,
      html,
      ...(lampiran.length ? { attachments: lampiran } : {}),
    });

    console.log(`[email] Terkirim ke ${to}: ${subject}`);
    return true;
  } catch (error) {
    // Jangan lempar error — cukup catat. Proses utama tetap lanjut.
    console.error('[email] Gagal mengirim email:', error.message);
    return false;
  }
}

// ── Template email AutoVision ───────────────────────────────────────────────
// Tampilan (26 Nov 2026): kartu putih dengan logo, baris pengirim "Tim AutoVision",
// garis putus-putus pemisah, dan blok kontak navy "Ada pertanyaan?" di bagian bawah.
const ASET_DIR = path.join(__dirname, '..', 'assets');
const ASET_EMAIL = {
  'autovision-logo': 'logo-email.png',
  'autovision-logo-putih': 'logo-email-putih.png',
  'autovision-avatar': 'avatar-email.png',
  'ikon-telepon': 'ikon-telepon.png',
  'ikon-email': 'ikon-email.png',
};
const adaAset = (cid) => fs.existsSync(path.join(ASET_DIR, ASET_EMAIL[cid]));
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

// Kontak & jam layanan (sama dengan halaman Kontak Kami di website).
// Instagram/Facebook belum ditampilkan sampai akun resminya ada.
const KONTAK = {
  whatsapp: '+62 896-7938-2029',
  waLink: 'https://wa.me/6289679382029',
  email: 'halo.autovision@gmail.com',
  jam: 'Senin – Sabtu, 08.00 – 17.00 WIB',
};

const F = "font-family:'Segoe UI',Helvetica,Arial,sans-serif;";
const WARNA = {
  latar: '#eef2f8',
  teks: '#1f2a44',
  redup: '#8a94a6',
  judul: '#0b1b3b',
  biru: '#2563eb',
  garis: '#cfd6e2',
  navy: '#0b1b3b',
  aksen: '#6cb4ff',
};

// Format tanggal/jam untuk isi email (DD/MM/YYYY), tanpa konversi zona waktu:
// ('2026-11-18', '10:00:00') -> '18/11/2026, pukul 10:00 WIB'
const { formatTanggal } = require('./tanggal');
function jadwalEmail(tanggal, jam) {
  if (!tanggal) return '-';
  const j = String(jam || '').slice(0, 5);
  return `${formatTanggal(tanggal)}${j ? `, pukul ${j} WIB` : ''}`;
}
// Teks dari pengguna (alamat, alasan, dsb.) di-escape agar tidak dianggap HTML.
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupiahEmail = (n) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`;
// Tautan ke halaman website, mis. linkWeb('/customer/booking/12')
const linkWeb = (p) => `${FRONTEND_URL}${p}`;

// Waktu kirim untuk baris pengirim, selalu WIB: '26/11/2026, 01:39 WIB'
function waktuKirim(d = new Date()) {
  const b = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d).forEach(({ type, value }) => { b[type] = value; });
  return `${b.day}/${b.month}/${b.year}, ${b.hour}:${b.minute} WIB`;
}

/**
 * Template HTML email AutoVision.
 * @param {Object} o
 * @param {string}  o.title       - judul email (baris tebal di bawah logo)
 * @param {string}  [o.name]      - nama penerima ("Halo <nama>,")
 * @param {string[]} [o.lines]    - paragraf isi (boleh berisi <b>)
 * @param {Array<[string,string]>} [o.info] - kotak rincian, mis. [['Nomor booking','BK-MBL-26-0001'], ...]
 * @param {{label:string,url:string,showLink?:boolean}} [o.button] - tombol tindakan;
 *        showLink: tampilkan juga tautannya dalam bentuk teks
 * @param {string[]} [o.afterLines] - paragraf setelah kotak rincian/tombol
 * @param {string}  [o.footerNote] - catatan kecil di bawah isi
 * @param {{cid:string,caption?:string}} [o.image] - gambar inline (mis. bukti transfer)
 * @param {string}  [o.kode]      - kode verifikasi yang ditampilkan besar (mis. kode login 6 digit)
 */
function emailTemplate({ title, name, lines = [], info, button, afterLines = [], footerNote, image, kode }) {
  const paragraf = (arr) => arr.map((l) =>
    `<p style="margin:0 0 14px;color:${WARNA.teks};font-size:15px;line-height:1.65;${F}">${l}</p>`).join('');

  const kotakInfo = Array.isArray(info) && info.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;border-collapse:separate;background:#f6f8fc;border-radius:10px;">
        ${info.map(([label, nilai], i) => `
        <tr>
          <td style="padding:10px 16px;${i ? `border-top:1px dotted ${WARNA.garis};` : ''}color:${WARNA.redup};font-size:13px;width:38%;vertical-align:top;${F}">${label}</td>
          <td style="padding:10px 16px;${i ? `border-top:1px dotted ${WARNA.garis};` : ''}color:${WARNA.judul};font-size:14px;font-weight:bold;vertical-align:top;${F}">${esc(nilai)}</td>
        </tr>`).join('')}
      </table>`
    : '';

  // Kode verifikasi ditampilkan besar dan berjarak agar mudah dibaca dan disalin.
  const kotakKode = kode
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;">
        <tr><td style="background:#eef4ff;border:1px dashed #9bbcf5;border-radius:12px;padding:16px 28px;">
          <span style="color:${WARNA.biru};font-size:32px;font-weight:900;letter-spacing:10px;font-family:'Courier New',Courier,monospace;">${esc(kode)}</span>
        </td></tr>
      </table>`
    : '';

  const tombol = button && button.url
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;">
        <tr><td style="border-radius:999px;background:${WARNA.biru};">
          <a href="${button.url}" target="_blank" style="display:inline-block;padding:12px 26px;color:#ffffff;font-size:14px;font-weight:bold;letter-spacing:.02em;text-decoration:none;border-radius:999px;${F}">${button.label}</a>
        </td></tr>
      </table>`
    : '';

  // Gambar inline (mis. bukti transfer). Dirujuk lewat CID agar tetap tampil
  // walau file aslinya di server diproteksi dan tidak bisa diakses publik.
  const gambar = image?.cid
    ? `<div style="margin:20px 0 4px;">
         ${image.caption ? `<p style="margin:0 0 8px;color:${WARNA.redup};font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:.08em;${F}">${image.caption}</p>` : ''}
         <img src="cid:${image.cid}" alt="${image.caption || 'Lampiran'}" style="max-width:100%;border-radius:10px;border:1px solid #e3e8f0;display:block;" />
       </div>`
    : '';

  const garisTitik = `<tr><td style="padding:0 44px;" class="av-pad"><div style="border-top:1px dotted ${WARNA.garis};font-size:0;line-height:0;">&nbsp;</div></td></tr>`;

  const logo = adaAset('autovision-logo')
    ? `<img src="cid:autovision-logo" alt="AutoVision" width="170" style="display:block;width:170px;height:auto;border:0;" />`
    : `<span style="color:${WARNA.judul};font-size:22px;font-weight:900;letter-spacing:.04em;${F}">AUTOVISION</span>`;

  const avatar = adaAset('autovision-avatar')
    ? `<img src="cid:autovision-avatar" alt="" width="40" height="40" style="display:block;width:40px;height:40px;border:0;" />`
    : `<div style="width:40px;height:40px;border-radius:10px;background:#eaf2ff;"></div>`;

  const ikon = (cid) => adaAset(cid)
    ? `<img src="cid:${cid}" alt="" width="18" height="18" style="display:inline-block;width:18px;height:18px;border:0;vertical-align:-4px;margin-right:7px;" />`
    : '';

  const logoKaki = adaAset('autovision-logo-putih')
    ? `<a href="${FRONTEND_URL}" target="_blank" style="text-decoration:none;"><img src="cid:autovision-logo-putih" alt="AutoVision" width="120" style="display:inline-block;width:120px;height:auto;border:0;" /></a>`
    : `<a href="${FRONTEND_URL}" target="_blank" style="color:#ffffff;font-size:16px;font-weight:900;letter-spacing:.06em;text-decoration:none;${F}">AUTOVISION</a>`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${title}</title>
  <style>
    @media only screen and (max-width:520px) {
      .av-pad { padding-left:22px !important; padding-right:22px !important; }
      .av-isi { padding-left:0 !important; }
      .av-kontak td { display:block !important; padding:6px 0 !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:${WARNA.latar};">
  <div style="background:${WARNA.latar};padding:32px 12px 28px;${F}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;">
      <!-- Logo -->
      <tr>
        <td style="padding:38px 44px 0;" class="av-pad">${logo}</td>
      </tr>
      <!-- Judul + keterangan singkat -->
      <tr>
        <td style="padding:24px 44px 20px;" class="av-pad">
          <p style="margin:0 0 6px;color:${WARNA.judul};font-size:16px;font-weight:bold;line-height:1.4;${F}">${title}</p>
          <p style="margin:0;color:#3b4a6b;font-size:13px;line-height:1.6;${F}">Email ini dikirim otomatis oleh sistem AutoVision. Untuk bertanya, hubungi kontak di bagian bawah email.</p>
        </td>
      </tr>
      ${garisTitik}
      <!-- Pengirim -->
      <tr>
        <td style="padding:24px 44px 0;" class="av-pad">
          <table role="presentation" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width:40px;vertical-align:top;">${avatar}</td>
              <td style="padding-left:16px;vertical-align:middle;">
                <p style="margin:0;color:${WARNA.judul};font-size:15px;font-weight:bold;line-height:1.3;${F}">Tim AutoVision <span style="font-weight:normal;color:#3b4a6b;">(Customer Service)</span></p>
                <p style="margin:3px 0 0;color:#a3acbb;font-size:13px;line-height:1.3;${F}">${waktuKirim()}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <!-- Isi (menjorok sejajar nama pengirim) -->
      <tr>
        <td style="padding:18px 44px 34px;" class="av-pad">
          <div style="padding-left:56px;" class="av-isi">
            ${name ? `<p style="margin:0 0 14px;color:${WARNA.teks};font-size:15px;line-height:1.65;${F}">Halo <b>${name}</b>,</p>` : ''}
            ${paragraf(lines)}
            ${kotakKode}
            ${kotakInfo}
            ${tombol}
            ${button && button.url && button.showLink
              ? `<p style="margin:-8px 0 20px;color:${WARNA.redup};font-size:13px;line-height:1.6;${F}">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br/><a href="${button.url}" style="color:${WARNA.biru};word-break:break-all;">${button.url}</a></p>`
              : ''}
            ${paragraf(afterLines)}
            ${gambar}
            ${footerNote ? `<p style="margin:16px 0 0;color:${WARNA.redup};font-size:13px;line-height:1.6;${F}">${footerNote}</p>` : ''}
          </div>
        </td>
      </tr>
      <!-- Kontak -->
      <tr>
        <td style="background:${WARNA.navy};padding:36px 32px 30px;text-align:center;">
          <p style="margin:0;color:${WARNA.aksen};font-size:22px;font-weight:bold;letter-spacing:3px;text-transform:uppercase;${F}">Ada Pertanyaan?</p>
          <p style="margin:8px 0 0;color:#ffffff;font-size:17px;font-weight:bold;letter-spacing:.5px;${F}">Hubungi customer service kami</p>
          <p style="margin:12px auto 0;max-width:400px;color:#c9d3e6;font-size:13px;line-height:1.6;letter-spacing:.2px;${F}">Kami siap membantu melalui WhatsApp atau email pada hari ${KONTAK.jam}.</p>
          <table role="presentation" cellpadding="0" cellspacing="0" align="center" class="av-kontak" style="margin:20px auto 0;">
            <tr>
              <td style="padding:0 14px;">
                <a href="${KONTAK.waLink}" target="_blank" style="color:${WARNA.aksen};font-size:13px;font-weight:bold;letter-spacing:1px;text-decoration:none;white-space:nowrap;${F}">${ikon('ikon-telepon')}${KONTAK.whatsapp}</a>
              </td>
              <td style="padding:0 14px;">
                <a href="mailto:${KONTAK.email}" style="color:${WARNA.aksen};font-size:13px;font-weight:bold;letter-spacing:1px;text-decoration:none;text-transform:uppercase;white-space:nowrap;${F}">${ikon('ikon-email')}${KONTAK.email}</a>
              </td>
            </tr>
          </table>
          <div style="margin-top:26px;">${logoKaki}</div>
        </td>
      </tr>
    </table>
    <p style="max-width:600px;margin:18px auto 0;text-align:center;color:${WARNA.redup};font-size:12px;line-height:1.6;${F}">
      Mohon tidak membalas email ini karena kotak masuknya tidak dipantau.<br/>
      &copy; ${new Date().getFullYear()} AutoVision &middot; <a href="${FRONTEND_URL}" style="color:${WARNA.redup};text-decoration:underline;">${FRONTEND_URL.replace(/^https?:\/\//, '')}</a>
    </p>
  </div>
</body>
</html>`;
}

module.exports = { sendEmail, emailTemplate, FRONTEND_URL, jadwalEmail, rupiahEmail, linkWeb, esc, KONTAK };
