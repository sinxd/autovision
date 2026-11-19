import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Format tanggal tampilan DD/MM/YYYY (permintaan 20 Nov 2026), mis. "24/11/2026".
// Nilai dari server berupa string WIB ("YYYY-MM-DD" / "YYYY-MM-DD HH:MM:SS") dan dibaca apa adanya
// TANPA konversi timezone, supaya tanggal tidak mundur. Nilai ISO berzona (akhiran Z/offset) atau
// objek Date diubah ke zona Asia/Jakarta. Parameter opts dipertahankan agar pemanggil lama tetap
// berjalan, tetapi formatnya kini selalu DD/MM/YYYY (tanpa nama hari/bulan).
type BagianTanggal = { y: string; mo: string; d: string; jam: string | null };

function bagianTanggal(value: string | Date): BagianTanggal | null {
  if (!(value instanceof Date)) {
    const s = String(value).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/);
    if (m) return { y: m[1], mo: m[2], d: m[3], jam: m[4] ? `${m[4]}:${m[5]}` : null };
    value = new Date(s);
  }
  if (isNaN(value.getTime())) return null;
  const p: Record<string, string> = {};
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(value).forEach((x) => { p[x.type] = x.value; });
  return { y: p.year, mo: p.month, d: p.day, jam: `${p.hour}:${p.minute}` };
}

export function formatTanggal(value?: string | Date | null, _opts?: { weekday?: boolean; short?: boolean }) {
  if (!value) return "-";
  const b = bagianTanggal(value);
  return b ? `${b.d}/${b.mo}/${b.y}` : String(value);
}

// "2026-11-16 01:25:33" -> "16/11/2026 01:25 WIB" (tanpa jam bila nilainya hanya tanggal).
export function formatTanggalJam(value?: string | Date | null, _opts?: { weekday?: boolean; short?: boolean }) {
  if (!value) return "-";
  const b = bagianTanggal(value);
  if (!b) return String(value);
  return b.jam ? `${b.d}/${b.mo}/${b.y} ${b.jam} WIB` : `${b.d}/${b.mo}/${b.y}`;
}

// Format jam "HH:MM:SS" (kolom TIME) menjadi "10:00 WIB".
export function formatJam(value?: string | null) {
  if (!value) return "-";
  const jam = String(value).match(/^(\d{1,2}):(\d{2})/);
  return jam ? `${jam[1].padStart(2, "0")}:${jam[2]} WIB` : String(value);
}
