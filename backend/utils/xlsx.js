// Pembuat berkas Excel (.xlsx) sederhana tanpa pustaka tambahan (26 Nov 2026).
// Berkas .xlsx adalah arsip ZIP berisi beberapa file XML; di sini arsip dibuat
// tanpa kompresi (metode "stored") sehingga cukup memakai modul bawaan Node.
//
// buatXlsx([{ nama, kolom: [{ judul, lebar, angka }], baris: [[...], ...] }]) -> Buffer
//   - kolom.angka = true: sel ditulis sebagai angka dengan pemisah ribuan (#,##0)
//   - baris pertama tiap sheet adalah judul kolom (tebal)

// ── ZIP (stored) ─────────────────────────────────────────────────────────
const TABEL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = TABEL_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(berkas) {
  const lokal = [];
  const pusat = [];
  let offset = 0;
  for (const { nama, isi } of berkas) {
    const namaBuf = Buffer.from(nama, 'utf8');
    const data = Buffer.isBuffer(isi) ? isi : Buffer.from(isi, 'utf8');
    const crc = crc32(data);

    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);   // tanda local file header
    h.writeUInt16LE(20, 4);           // versi minimal
    h.writeUInt16LE(0x0800, 6);       // flag: nama berkas UTF-8
    h.writeUInt16LE(0, 8);            // metode: stored
    h.writeUInt16LE(0, 10);           // jam
    h.writeUInt16LE(0x21, 12);        // tanggal (1 Jan 1980)
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(data.length, 18);
    h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(namaBuf.length, 26);
    h.writeUInt16LE(0, 28);
    lokal.push(h, namaBuf, data);

    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);   // tanda central directory
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(0, 10);
    c.writeUInt16LE(0, 12);
    c.writeUInt16LE(0x21, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(namaBuf.length, 28);
    c.writeUInt32LE(offset, 42);
    pusat.push(c, namaBuf);

    offset += 30 + namaBuf.length + data.length;
  }
  const pusatBuf = Buffer.concat(pusat);
  const akhir = Buffer.alloc(22);
  akhir.writeUInt32LE(0x06054b50, 0); // tanda end of central directory
  akhir.writeUInt16LE(berkas.length, 8);
  akhir.writeUInt16LE(berkas.length, 10);
  akhir.writeUInt32LE(pusatBuf.length, 12);
  akhir.writeUInt32LE(offset, 16);
  return Buffer.concat([...lokal, pusatBuf, akhir]);
}

// ── SpreadsheetML ────────────────────────────────────────────────────────
const esc = (t) => String(t ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function namaKolom(i) {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// Gaya sel: 0 biasa, 1 tebal, 2 angka #,##0, 3 tebal + angka
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function sheetXml({ kolom, baris, barisTebal = [] }) {
  const cols = kolom.map((k, i) => `<col min="${i + 1}" max="${i + 1}" width="${k.lebar || 16}" customWidth="1"/>`).join('');
  const tebal = new Set(barisTebal);
  const rows = [kolom.map((k) => k.judul), ...baris].map((r, ri) => {
    const sel = r.map((v, ci) => {
      const ref = `${namaKolom(ci)}${ri + 1}`;
      const judul = ri === 0;
      const bold = judul || tebal.has(ri);
      if (v === null || v === undefined || v === '') return '';
      if (!judul && kolom[ci]?.angka && typeof v === 'number' && Number.isFinite(v)) {
        return `<c r="${ref}" s="${bold ? 3 : 2}"><v>${v}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('');
    return `<row r="${ri + 1}">${sel}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
}

function buatXlsx(sheets) {
  const n = sheets.length;
  const berkas = [
    { nama: '[Content_Types].xml', isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
</Types>` },
    { nama: '_rels/.rels', isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>` },
    { nama: 'xl/workbook.xml', isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${sheets.map((s, i) => `<sheet name="${esc(String(s.nama).slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>` },
    { nama: 'xl/_rels/workbook.xml.rels', isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>` },
    { nama: 'xl/styles.xml', isi: STYLES },
    ...sheets.map((s, i) => ({ nama: `xl/worksheets/sheet${i + 1}.xml`, isi: sheetXml(s) })),
  ];
  return zip(berkas);
}

module.exports = { buatXlsx };
