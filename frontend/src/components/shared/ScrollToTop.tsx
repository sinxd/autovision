import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Posisi gulir saat berpindah halaman:
 * - pindah lewat menu/link (PUSH/REPLACE) -> mulai dari atas;
 * - tombol Back/Forward browser (POP)      -> kembali ke posisi terakhir di halaman itu.
 * Halaman admin & inspektor bergulir di dalam area konten (<main data-gulir-utama>),
 * bukan di jendela browser, jadi area itu ikut diatur.
 */
const posisi = new Map<string, number>();
const areaGulir = (): HTMLElement | null => document.querySelector("[data-gulir-utama]");
const ambilPosisi = () => areaGulir()?.scrollTop ?? window.scrollY;
const aturPosisi = (y: number) => {
  const el = areaGulir();
  if (el) el.scrollTop = y;
  window.scrollTo(0, el ? 0 : y);
};

export default function ScrollToTop() {
  const { key, pathname } = useLocation();
  const jenis = useNavigationType();
  const kunciAktif = useRef(key);
  const pathSebelum = useRef(pathname);

  // Catat posisi gulir halaman yang sedang dibuka.
  useEffect(() => {
    let rencana = 0;
    const catat = () => {
      cancelAnimationFrame(rencana);
      rencana = requestAnimationFrame(() => posisi.set(kunciAktif.current, ambilPosisi()));
    };
    document.addEventListener("scroll", catat, true);
    return () => {
      document.removeEventListener("scroll", catat, true);
      cancelAnimationFrame(rencana);
    };
  }, []);

  useLayoutEffect(() => {
    kunciAktif.current = key;
    const gantiHalaman = pathSebelum.current !== pathname;
    pathSebelum.current = pathname;

    if (jenis !== "POP") {
      // Perubahan yang tetap di halaman yang sama (mis. query string) tidak menggulir.
      if (gantiHalaman) aturPosisi(0);
      return;
    }
    const target = posisi.get(key);
    if (target == null) { aturPosisi(0); return; }

    // Back/Forward: isi halaman dimuat ulang dari server, jadi coba beberapa kali sampai
    // halamannya cukup panjang (maks. 2 detik). Berhenti bila pengguna menggulir sendiri.
    let id = 0;
    let berhenti = false;
    const stop = () => { berhenti = true; };
    window.addEventListener("wheel", stop, { once: true, passive: true });
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    const mulai = performance.now();
    const coba = () => {
      if (berhenti) return;
      aturPosisi(target);
      if (Math.abs(ambilPosisi() - target) > 2 && performance.now() - mulai < 2000) id = requestAnimationFrame(coba);
    };
    coba();
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, [key, pathname, jenis]);

  return null;
}
