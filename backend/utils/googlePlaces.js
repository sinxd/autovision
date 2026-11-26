// ─────────────────────────────────────────────────────────────────────────────
// Bengkel dari Google Maps lewat Google Places API (New) — 26 Nov 2026.
//
// Sesuai ketentuan Google Maps Platform, database AutoVision HANYA menyimpan
// place ID. Nama, alamat, telepon, rating, dan status buka diambil langsung
// dari Google setiap kali daftar bengkel ditampilkan. Untuk menghemat kuota,
// hasil yang sama dipakai ulang selama beberapa menit di memori server saja
// (tidak pernah ditulis ke database).
//
// .env: GOOGLE_PLACES_API_KEY=<API key dengan Places API (New) diaktifkan>
// FAIL-SAFE: tanpa API key, fitur Google dimatikan dan bengkel manual tetap jalan.
// ─────────────────────────────────────────────────────────────────────────────
const BASE = process.env.GOOGLE_PLACES_BASE_URL || 'https://places.googleapis.com/v1'; // BASE_URL hanya untuk pengujian
const TIMEOUT_MS = 8000;
const MEMO_MS = 5 * 60 * 1000;

const kunci = () => process.env.GOOGLE_PLACES_API_KEY || '';
const placesAktif = () => !!kunci();

const FIELD_DETAIL = [
  'id', 'displayName', 'formattedAddress', 'nationalPhoneNumber', 'rating',
  'userRatingCount', 'googleMapsUri', 'businessStatus', 'currentOpeningHours.openNow',
].join(',');
const FIELD_CARI = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.rating',
  'places.userRatingCount', 'places.googleMapsUri', 'places.businessStatus',
].join(',');

// Tautan Google Maps yang dibentuk dari place ID (boleh dipakai tanpa memanggil API)
const urlMaps = (placeId) =>
  `https://www.google.com/maps/search/?api=1&query=Google&query_place_id=${encodeURIComponent(placeId)}`;

class PlacesError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

let pesanTerakhir = '';
function catatGalat(pesan) {
  // Hindari log berulang tiap permintaan untuk galat yang sama (mis. API key salah)
  if (pesan !== pesanTerakhir) console.error('[places]', pesan);
  pesanTerakhir = pesan;
}

async function panggil(url, opsi) {
  if (!placesAktif()) throw new PlacesError('Google Places API belum diaktifkan (GOOGLE_PLACES_API_KEY kosong).', 503);
  let res;
  try {
    res = await fetch(url, { ...opsi, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    throw new PlacesError(`Tidak bisa menghubungi Google: ${e.message}`, 502);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 || res.status === 400) {
    throw new PlacesError('Tempat tidak ditemukan di Google Maps.', 404);
  }
  if (!res.ok) {
    const pesan = data?.error?.message || `HTTP ${res.status}`;
    catatGalat(pesan);
    throw new PlacesError(pesan, res.status === 403 ? 503 : 502);
  }
  pesanTerakhir = '';
  return data;
}

const bentuk = (p) => ({
  place_id: p.id,
  nama: p.displayName?.text || '',
  alamat: p.formattedAddress || '',
  telepon: p.nationalPhoneNumber || '',
  rating: typeof p.rating === 'number' ? p.rating : null,
  jumlah_ulasan: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
  maps_url: p.googleMapsUri || urlMaps(p.id),
  buka_sekarang: typeof p.currentOpeningHours?.openNow === 'boolean' ? p.currentOpeningHours.openNow : null,
  tutup_permanen: p.businessStatus === 'CLOSED_PERMANENTLY',
});

// Pencarian teks, mis. "bengkel mobil Surabaya" (untuk admin memilih bengkel)
async function cariTempat(teks) {
  const data = await panggil(`${BASE}/places:searchText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': kunci(), 'X-Goog-FieldMask': FIELD_CARI },
    body: JSON.stringify({ textQuery: teks, languageCode: 'id', regionCode: 'ID', pageSize: 10 }),
  });
  return (data.places || []).map(bentuk);
}

const memo = new Map(); // placeId -> { at, nilai: Promise }
async function detailTempat(placeId) {
  const m = memo.get(placeId);
  if (m && Date.now() - m.at < MEMO_MS) return m.nilai;
  const nilai = panggil(`${BASE}/places/${encodeURIComponent(placeId)}?languageCode=id&regionCode=ID`, {
    headers: { 'X-Goog-Api-Key': kunci(), 'X-Goog-FieldMask': FIELD_DETAIL },
  }).then(bentuk);
  memo.set(placeId, { at: Date.now(), nilai });
  nilai.catch(() => memo.delete(placeId)); // galat tidak ikut diingat
  if (memo.size > 500) memo.delete(memo.keys().next().value);
  return nilai;
}

/**
 * Lengkapi baris bengkel yang terhubung ke Google dengan data terbaru.
 * Bengkel manual (tanpa place_id) dikembalikan apa adanya dengan sumber 'manual'.
 */
async function lengkapiBengkel(rows) {
  return Promise.all(rows.map(async (w) => {
    if (!w.place_id) return { ...w, sumber: 'manual' };
    const dasar = { ...w, sumber: 'google', maps_url: urlMaps(w.place_id), rating: null };
    try {
      const g = await detailTempat(w.place_id);
      return {
        ...dasar,
        name: g.nama || 'Bengkel (Google Maps)',
        address: g.alamat || null,
        phone: g.telepon || null,
        rating: g.rating,
        rating_count: g.jumlah_ulasan,
        maps_url: g.maps_url,
        open_now: g.buka_sekarang,
        closed_permanently: g.tutup_permanen,
      };
    } catch (e) {
      return { ...dasar, name: 'Bengkel (data Google tidak tersedia)', address: null, phone: null, google_error: true };
    }
  }));
}

module.exports = { placesAktif, cariTempat, detailTempat, lengkapiBengkel, urlMaps, PlacesError };
