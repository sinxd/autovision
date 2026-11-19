import { getFileUrl } from "@/lib/api";

// Satu foto/video hasil inspeksi yang bisa dipratinjau.
export type MediaInspeksi = {
  type: "image" | "video";
  src: string;      // URL lengkap (sudah berisi token akses /uploads)
  caption?: string; // keterangan, mis. "Tampak Depan" atau "Lampu Depan — retak"
  group?: string;   // kelompok, mis. "Foto Keseluruhan", "Mesin"
};

const parse = (v: any) => {
  if (!v) return null;
  if (typeof v === "string") {
    try { return JSON.parse(v); } catch { return null; }
  }
  return v;
};

const SISI: [string, string][] = [
  ["front", "Tampak Depan"], ["rear", "Tampak Belakang"], ["left", "Tampak Kiri"], ["right", "Tampak Kanan"],
  ["perspective_fl", "Perspektif Depan-Kiri"], ["perspective_br", "Perspektif Belakang-Kanan"],
];

/**
 * Mengumpulkan seluruh foto & video dari satu hasil inspeksi, berurutan:
 * foto keseluruhan -> foto/video tiap item (Eksterior, Interior/Instrumen, Mesin, Kaki-kaki) -> dokumen Samsat.
 * Dipakai halaman hasil inspeksi (customer & admin) dan halaman detail booking admin.
 */
export function kumpulkanMediaInspeksi(insp: any, isMotor = false): MediaInspeksi[] {
  if (!insp) return [];
  const out: MediaInspeksi[] = [];

  const foto = parse(insp.images);
  if (foto && typeof foto === "object" && !Array.isArray(foto)) {
    SISI.forEach(([k, label]) => {
      if (foto[k]) out.push({ type: "image", src: getFileUrl(foto[k]), caption: label, group: "Foto Keseluruhan" });
    });
  }

  const KATEGORI: [string, string][] = [
    ["exterior_checklist", "Eksterior"],
    ["interior_checklist", isMotor ? "Instrumen & Kemudi" : "Interior"],
    ["engine_checklist", "Mesin"],
    ["kakikaki_checklist", "Kaki-kaki"],
  ];
  KATEGORI.forEach(([kolom, grup]) => {
    const daftar = parse(insp[kolom]);
    if (!Array.isArray(daftar)) return;
    daftar.forEach((it: any) => {
      const label = String(it?.label || "");
      (Array.isArray(it?.images) ? it.images : []).forEach((img: any) => {
        const url = typeof img === "string" ? img : img?.url;
        if (!url) return;
        const ket = typeof img === "string" ? "" : (img?.caption || "");
        out.push({ type: "image", src: getFileUrl(url), caption: ket ? `${label} — ${ket}` : label, group: grup });
      });
      if (it?.video) out.push({ type: "video", src: getFileUrl(it.video), caption: `Video — ${label}`, group: grup });
    });
  });

  if (insp.samsat_screenshot) {
    out.push({ type: "image", src: getFileUrl(insp.samsat_screenshot), caption: "Bukti Screenshot Samsat", group: "Dokumen" });
  }
  return out;
}

// Mengelompokkan media per group dengan tetap menyimpan indeks aslinya (untuk membuka pratinjau).
export function kelompokkanMedia(media: MediaInspeksi[]) {
  const peta = new Map<string, { m: MediaInspeksi; i: number }[]>();
  media.forEach((m, i) => {
    const g = m.group || "Lainnya";
    if (!peta.has(g)) peta.set(g, []);
    peta.get(g)!.push({ m, i });
  });
  return Array.from(peta.entries());
}
