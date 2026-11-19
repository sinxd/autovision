import * as z from "zod";

// Aturan password (permintaan 20 Nov 2026), sama dengan backend/utils/password.js.
export const SYARAT_PASSWORD = [
  { label: "Minimal 8 karakter", cek: (p: string) => p.length >= 8 },
  { label: "Mengandung huruf", cek: (p: string) => /[A-Za-z]/.test(p) },
  { label: "Mengandung angka", cek: (p: string) => /\d/.test(p) },
  { label: "Mengandung karakter khusus (mis. ! @ # ?)", cek: (p: string) => /[^A-Za-z0-9\s]/.test(p) },
];

export const PESAN_PASSWORD =
  "Password minimal 8 karakter dan wajib mengandung huruf, angka, dan karakter khusus (mis. ! @ # ?).";

export const passwordValid = (p?: string | null) => SYARAT_PASSWORD.every((s) => s.cek(p || ""));

export const passwordSchema = z.string().refine((p) => passwordValid(p), { message: PESAN_PASSWORD });
