// Memetakan KODE PLAT kendaraan ke portal e-Samsat resmi provinsi yang tepat.
// Fokus: Jawa Timur, Jawa Barat, dan Jabodetabek (DKI Jakarta).
// URL diverifikasi dari situs resmi (.go.id). Provinsi lain -> fallback nasional.

export type SamsatInfo = {
  region: string;   // label wilayah (mis. "Jawa Timur")
  url: string;      // URL portal cek pajak resmi
  detected: boolean; // true jika plat dikenali ke salah satu wilayah utama
};

// Kode plat per wilayah (huruf depan nomor polisi)
const JATIM = ["L", "M", "N", "P", "S", "W", "AE", "AG"]; // Surabaya, Madura, Malang, dst.
const JABAR = ["D", "E", "F", "T", "Z"];                    // Bandung, Cirebon, Bogor, dst.
const JABODETABEK = ["B"];                                  // DKI Jakarta + Bekasi/Depok/Tangerang

// URL portal resmi
const URL_JATIM = "https://bapenda.jatimprov.go.id/info/pkb";
const URL_JABAR = "https://bapenda.jabarprov.go.id/infopkb";
const URL_DKI = "https://samsat-pkb2.jakarta.go.id/";
const URL_NASIONAL = "https://e-samsat.id/"; // fallback: pilih provinsi manual

// Ambil huruf depan plat (1-2 huruf), mis. "L 1234 AB" -> "L", "AE 1234 XY" -> "AE"
export function platPrefix(plate?: string | null): string {
  if (!plate) return "";
  const clean = String(plate).toUpperCase().trim();
  const m = clean.match(/^[A-Z]+/);
  return m ? m[0] : "";
}

export function getSamsatInfo(plate?: string | null): SamsatInfo {
  const prefix = platPrefix(plate);
  if (JATIM.includes(prefix)) return { region: "Jawa Timur", url: URL_JATIM, detected: true };
  if (JABAR.includes(prefix)) return { region: "Jawa Barat", url: URL_JABAR, detected: true };
  if (JABODETABEK.includes(prefix)) return { region: "DKI Jakarta / Jabodetabek", url: URL_DKI, detected: true };
  return { region: "Provinsi lain", url: URL_NASIONAL, detected: false };
}
