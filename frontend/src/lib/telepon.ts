// Nomor telepon pengguna = nomor HP Indonesia (dipakai juga untuk tautan WhatsApp).
// Diterima: 08xx, +62 8xx, atau 62 8xx, boleh dengan spasi/tanda hubung. Disimpan sebagai 08xx.
export const PESAN_TELEPON =
  "Nomor telepon tidak valid. Gunakan nomor HP 10–13 digit yang diawali 08 (contoh: 081234567890).";

export function normalisasiTelepon(nilai: string): string {
  let t = String(nilai || "").replace(/[\s\-.()]/g, "");
  if (t.startsWith("+62")) t = "0" + t.slice(3);
  else if (t.startsWith("62")) t = "0" + t.slice(2);
  return t;
}

export const teleponValid = (nilai: string) => /^08[1-9]\d{7,10}$/.test(normalisasiTelepon(nilai));
