/**
 * Mesin estimasi nilai pasar kendaraan (otomatis).
 *
 * Estimasi = harga_dasar x faktor_penyusutan(usia) x faktor_kondisi(skor)
 *
 * - Penyusutan: ~12% pada tahun pertama, lalu ~9% per tahun berikutnya,
 *   dengan batas bawah 30% dari harga dasar (mobil tua tetap punya nilai).
 * - Kondisi: berdasarkan skor keseluruhan hasil inspeksi (A/B/C/D).
 * - Rentang: estimasi tengah +/- 7% sebagai kisaran harga wajar.
 *
 * Catatan: ini model estimasi deterministik berbasis data internal
 * (harga acuan + usia + kondisi), bukan scraping harga marketplace live.
 */
function calculateMarketValue({ basePrice, year, overallScore }) {
  const base = Number(basePrice);
  if (!base || base <= 0) return null;

  const currentYear = new Date().getFullYear();
  const yr = Number(year) || currentYear;
  const age = Math.max(0, currentYear - yr);

  // Faktor penyusutan
  let depreciation;
  if (age <= 0) {
    depreciation = 1.0;
  } else {
    // 12% tahun pertama, lalu 9% per tahun
    depreciation = 0.88 * Math.pow(0.91, age - 1);
  }
  depreciation = Math.max(depreciation, 0.30); // batas bawah 30%

  // Faktor kondisi dari skor keseluruhan
  const conditionMap = { A: 1.0, B: 0.93, C: 0.83, D: 0.72 };
  const condition = conditionMap[overallScore] || 0.85; // default bila skor belum ada

  const estimate = Math.round(base * depreciation * condition);
  const low = Math.round(estimate * 0.93);
  const high = Math.round(estimate * 1.07);

  return {
    base_price: base,
    age,
    depreciation_factor: Number(depreciation.toFixed(3)),
    condition_factor: condition,
    overall_score: overallScore || null,
    low,
    estimate,
    high,
  };
}

module.exports = { calculateMarketValue };
