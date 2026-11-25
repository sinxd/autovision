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

    // Logo di kepala email dilampirkan sebagai gambar inline (CID), karena banyak
    // aplikasi email memblokir gambar dari URL luar / data URI.
    const lampiran = Array.isArray(attachments) ? [...attachments] : [];
    if (String(html || '').includes(`cid:${LOGO_CID}`) && fs.existsSync(LOGO_PATH)) {
      lampiran.push({ filename: 'autovision-logo.png', path: LOGO_PATH, cid: LOGO_CID });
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
const LOGO_CID = 'autovision-logo';
const LOGO_PATH = path.join(__dirname, '..', 'assets', 'logo-email.png');
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

// Kontak & jam layanan (sama dengan halaman Kontak Kami di website).
const KONTAK = {
  whatsapp: '+62 896-7938-2029',
  waLink: 'https://wa.me/6289679382029',
  email: 'halo.autovision@gmail.com',
  jam: 'Senin – Sabtu, 08.00 – 17.00 WIB',
  instagram: 'https://instagram.com',
  facebook: 'https://facebook.com',
};

const F = 'font-family:Arial,Helvetica,sans-serif;';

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

/**
 * Template HTML email AutoVision.
 * @param {Object} o
 * @param {string}  o.title       - judul besar di kepala email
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
    `<p style="margin:0 0 14px;color:#1f2937;font-size:15px;line-height:1.65;${F}">${l}</p>`).join('');

  const kotakInfo = Array.isArray(info) && info.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;border-collapse:separate;background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #2563eb;border-radius:10px;">
        ${info.map(([label, nilai]) => `
        <tr>
          <td style="padding:9px 16px;color:#64748b;font-size:13px;width:36%;vertical-align:top;${F}">${label}</td>
          <td style="padding:9px 16px;color:#0f172a;font-size:14px;font-weight:bold;vertical-align:top;${F}">${esc(nilai)}</td>
        </tr>`).join('')}
      </table>`
    : '';

  // Kode verifikasi ditampilkan besar dan berjarak agar mudah dibaca dan disalin.
  const kotakKode = kode
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;">
        <tr><td style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:16px 28px;">
          <span style="color:#1d4ed8;font-size:32px;font-weight:900;letter-spacing:10px;font-family:'Courier New',Courier,monospace;">${esc(kode)}</span>
        </td></tr>
      </table>`
    : '';

  const tombol = button && button.url
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;">
        <tr><td style="border-radius:10px;background:#2563eb;">
          <a href="${button.url}" target="_blank" style="display:inline-block;padding:13px 26px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:10px;${F}">${button.label}</a>
        </td></tr>
      </table>`
    : '';

  // Gambar inline (mis. bukti transfer). Dirujuk lewat CID agar tetap tampil
  // walau file aslinya di server diproteksi dan tidak bisa diakses publik.
  const gambar = image?.cid
    ? `<div style="margin:20px 0 4px;">
         ${image.caption ? `<p style="margin:0 0 8px;color:#64748b;font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:.05em;${F}">${image.caption}</p>` : ''}
         <img src="cid:${image.cid}" alt="${image.caption || 'Lampiran'}" style="max-width:100%;border-radius:12px;border:1px solid #e2e8f0;display:block;" />
       </div>`
    : '';

  return `
  <div style="background:#eef2f7;padding:28px 12px;${F}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <!-- Kepala: logo + judul -->
      <tr>
        <td style="background:#f3f4f6;padding:26px 30px;border-bottom:1px solid #e5e7eb;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td style="width:150px;vertical-align:middle;">
                ${fs.existsSync(LOGO_PATH)
                  ? `<img src="cid:${LOGO_CID}" alt="AutoVision" width="140" style="display:block;width:140px;height:auto;border:0;" />`
                  : `<span style="color:#1d4ed8;font-size:20px;font-weight:900;letter-spacing:.02em;${F}">AUTOVISION</span>`}
              </td>
              <td style="vertical-align:middle;padding-left:18px;">
                <h1 style="margin:0;color:#111827;font-size:22px;line-height:1.3;font-weight:800;${F}">${title}</h1>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <!-- Isi -->
      <tr>
        <td style="padding:30px 30px 10px;">
          ${name ? `<p style="margin:0 0 16px;color:#1f2937;font-size:15px;${F}">Halo <b>${name}</b>,</p>` : ''}
          ${paragraf(lines)}
          ${kotakKode}
          ${kotakInfo}
          ${tombol}
          ${button && button.url && button.showLink
            ? `<p style="margin:-10px 0 20px;color:#6b7280;font-size:13px;line-height:1.6;${F}">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br/><a href="${button.url}" style="color:#2563eb;word-break:break-all;">${button.url}</a></p>`
            : ''}
          ${paragraf(afterLines)}
          ${gambar}
          <p style="margin:6px 0 0;color:#1f2937;font-size:15px;line-height:1.65;${F}">
            Jam operasional customer service: ${KONTAK.jam}.
          </p>
          ${footerNote ? `<p style="margin:16px 0 0;color:#6b7280;font-size:13px;line-height:1.6;${F}">${footerNote}</p>` : ''}
        </td>
      </tr>
      <!-- Bantuan -->
      <tr>
        <td style="padding:18px 30px 24px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e5e7eb;">
            <tr>
              <td style="padding-top:16px;color:#6b7280;font-size:13px;line-height:1.6;${F}">
                Butuh bantuan? Hubungi kami melalui
                <a href="${KONTAK.waLink}" style="color:#2563eb;text-decoration:none;font-weight:bold;">WhatsApp ${KONTAK.whatsapp}</a>
                atau <a href="mailto:${KONTAK.email}" style="color:#2563eb;text-decoration:none;font-weight:bold;">${KONTAK.email}</a>.
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <!-- Kaki -->
      <tr>
        <td style="background:#0b1b3b;padding:18px 30px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td style="color:#94a3b8;font-size:12px;line-height:1.5;${F}">
                Email ini dikirim otomatis oleh sistem AutoVision. Mohon tidak membalas email ini.<br/>
                <a href="${FRONTEND_URL}" style="color:#cbd5e1;text-decoration:none;">${FRONTEND_URL.replace(/^https?:\/\//, '')}</a>
              </td>
              <td style="text-align:right;color:#94a3b8;font-size:12px;white-space:nowrap;${F}">
                Ikuti kami<br/>
                <a href="${KONTAK.instagram}" style="color:#ffffff;text-decoration:none;font-weight:bold;">Instagram</a>
                &nbsp;·&nbsp;
                <a href="${KONTAK.facebook}" style="color:#ffffff;text-decoration:none;font-weight:bold;">Facebook</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </div>`;
}

module.exports = { sendEmail, emailTemplate, FRONTEND_URL, jadwalEmail, rupiahEmail, linkWeb, esc };
