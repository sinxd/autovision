import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Format tanggal "YYYY-MM-DD" (atau ISO) ke Bahasa Indonesia TANPA konversi
// timezone, supaya tanggal tidak mundur (mis. 29 jadi 28/26).
const BULAN_ID = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const HARI_ID = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];

export function formatTanggal(value?: string | null, opts?: { weekday?: boolean; short?: boolean }) {
  if (!value) return "-";
  // Ambil bagian tanggal saja (buang waktu / 'T...').
  const datePart = String(value).split("T")[0].split(" ")[0];
  const m = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return value;
  const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
  const namaBulan = opts?.short ? BULAN_ID[mo].slice(0, 3) : BULAN_ID[mo];
  let out = `${d} ${namaBulan} ${y}`;
  if (opts?.weekday) {
    // hitung nama hari tanpa pengaruh timezone (pakai UTC)
    const hari = HARI_ID[new Date(Date.UTC(y, mo, d)).getUTCDay()];
    out = `${hari}, ${out}`;
  }
  return out;
}

// Format waktu "YYYY-MM-DD HH:MM:SS" dari server (sudah WIB, dateStrings) menjadi
// "16 November 2026, 01:25 WIB" tanpa konversi timezone.
export function formatTanggalJam(value?: string | null, opts?: { weekday?: boolean; short?: boolean }) {
  if (!value) return "-";
  const jam = String(value).match(/[T ](\d{2}):(\d{2})/);
  const tgl = formatTanggal(value, opts);
  return jam ? `${tgl}, ${jam[1]}:${jam[2]} WIB` : tgl;
}

// Format jam "HH:MM:SS" (kolom TIME) menjadi "10:00 WIB".
export function formatJam(value?: string | null) {
  if (!value) return "-";
  const jam = String(value).match(/^(\d{1,2}):(\d{2})/);
  return jam ? `${jam[1].padStart(2, "0")}:${jam[2]} WIB` : String(value);
}
