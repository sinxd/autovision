// Gulir ke atas setelah berpindah langkah/tab di dalam halaman yang sama
// (mis. tombol Selanjutnya pada form booking dan form inspeksi).
// Halaman admin & inspektor bergulir di <main data-gulir-utama>; halaman lain di jendela browser.

/** Ke paling atas halaman. */
export function gulirKeAtasHalaman() {
  const area = document.querySelector<HTMLElement>("[data-gulir-utama]");
  if (area) area.scrollTo({ top: 0, behavior: "smooth" });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/** Ke bagian atas sebuah elemen, hanya bila bagian atasnya sedang tidak terlihat. */
export function gulirKeAtasElemen(el: HTMLElement | null, jarak = 16) {
  if (!el) return;
  const area = document.querySelector<HTMLElement>("[data-gulir-utama]");
  const atasEl = el.getBoundingClientRect().top;
  const atasArea = area ? area.getBoundingClientRect().top : 80; // 80 = header lengket halaman customer
  if (atasEl >= atasArea) return;
  if (area) area.scrollBy({ top: atasEl - atasArea - jarak, behavior: "smooth" });
  else window.scrollBy({ top: atasEl - atasArea - jarak, behavior: "smooth" });
}
