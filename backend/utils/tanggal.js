// Format tanggal tampilan DD/MM/YYYY (permintaan 20 Nov 2026) untuk email, notifikasi, pesan, dan PDF.
// Nilai dari basis data berupa string WIB ("2026-11-24" / "2026-11-24 13:30:00", dateStrings: true),
// sehingga dibaca apa adanya tanpa konversi zona waktu. Objek Date diubah ke zona Asia/Jakarta.
function bagian(value) {
  if (value === null || value === undefined || value === '') return null;
  if (!(value instanceof Date)) {
    const s = String(value).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/);
    if (m) return { y: m[1], mo: m[2], d: m[3], jam: m[4] ? `${m[4]}:${m[5]}` : null };
    value = new Date(s);                        // mis. ISO dengan Z atau offset
  }
  if (isNaN(value)) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(value).map((x) => [x.type, x.value]));
  return { y: p.year, mo: p.month, d: p.day, jam: `${p.hour}:${p.minute}` };
}

// '2026-11-24' -> '24/11/2026'
function formatTanggal(value) {
  const b = bagian(value);
  return b ? `${b.d}/${b.mo}/${b.y}` : (value ? String(value) : '-');
}

// '2026-11-24 13:30:00' -> '24/11/2026 13:30 WIB' (tanpa jam bila nilainya hanya tanggal)
function formatTanggalJam(value) {
  const b = bagian(value);
  if (!b) return value ? String(value) : '-';
  return b.jam ? `${b.d}/${b.mo}/${b.y} ${b.jam} WIB` : `${b.d}/${b.mo}/${b.y}`;
}

module.exports = { formatTanggal, formatTanggalJam };
