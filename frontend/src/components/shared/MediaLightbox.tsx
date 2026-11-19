import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X, Play, Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MediaInspeksi } from "@/lib/mediaInspeksi";

// Kotak kecil (thumbnail) foto/video. Diklik untuk membuka pratinjau.
export function MediaThumb({ m, onClick, className }: { m: MediaInspeksi; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={m.caption}
      className={cn("group relative block overflow-hidden rounded-xl border border-slate-200 bg-slate-100", className)}
    >
      {m.type === "image" ? (
        <img src={m.src} alt={m.caption || "Foto inspeksi"} loading="lazy"
          className="w-full h-full object-cover transition-transform group-hover:scale-105" />
      ) : (
        // #t=0.1 agar browser menampilkan frame awal video sebagai gambar sampul
        <video src={`${m.src}#t=0.1`} preload="metadata" muted playsInline
          className="w-full h-full object-cover pointer-events-none bg-black" />
      )}
      <span className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/20 transition-colors">
        {m.type === "video" ? (
          <span className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center shadow">
            <Play size={18} className="text-blue-600 ml-0.5" fill="currentColor" />
          </span>
        ) : (
          <Maximize2 size={18} className="text-white opacity-0 group-hover:opacity-100 drop-shadow" />
        )}
      </span>
    </button>
  );
}

/**
 * Pratinjau foto/video layar penuh dengan navigasi:
 * tombol kiri/kanan, tombol panah keyboard, geser (swipe) di HP, Esc untuk menutup,
 * dan deretan thumbnail di bawah.
 */
export function MediaLightbox({ items, index, onClose, onChange }: {
  items: MediaInspeksi[];
  index: number | null;
  onClose: () => void;
  onChange: (i: number) => void;
}) {
  const buka = index !== null && index >= 0 && index < items.length;
  const n = items.length;
  const awalSentuh = useRef<number | null>(null);
  const thumbAktif = useRef<HTMLButtonElement | null>(null);

  const geser = (arah: number) => {
    if (buka && n > 1) onChange(((index as number) + arah + n) % n);
  };

  useEffect(() => {
    if (!buka) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") geser(1);
      else if (e.key === "ArrowLeft") geser(-1);
    };
    window.addEventListener("keydown", onKey);
    const overflowLama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflowLama;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buka, index, n]);

  useEffect(() => {
    thumbAktif.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [index]);

  if (!buka) return null;
  const m = items[index as number];

  return (
    <div
      className="fixed inset-0 z-[999] bg-black/95 flex flex-col animate-in fade-in"
      onClick={onClose}
      onTouchStart={(e) => { awalSentuh.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (awalSentuh.current === null) return;
        const dx = e.changedTouches[0].clientX - awalSentuh.current;
        awalSentuh.current = null;
        if (Math.abs(dx) > 50) geser(dx < 0 ? 1 : -1);
      }}
    >
      {/* Bilah atas */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0">
          <p className="text-sm font-bold truncate">{m.caption}</p>
          <p className="text-xs text-white/60">{m.group ? `${m.group} · ` : ""}{(index as number) + 1} dari {n}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Tutup"
          className="w-10 h-10 shrink-0 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
          <X size={20} />
        </button>
      </div>

      {/* Foto / video */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2 sm:px-16">
        <div className="max-w-full max-h-full flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
          {m.type === "image" ? (
            <img key={m.src} src={m.src} alt={m.caption || ""} className="max-w-full max-h-[calc(100vh-190px)] object-contain rounded-lg shadow-2xl" />
          ) : (
            <video key={m.src} src={m.src} controls autoPlay playsInline className="max-w-full max-h-[calc(100vh-190px)] rounded-lg shadow-2xl bg-black" />
          )}
        </div>
        {n > 1 && (
          <>
            <button type="button" aria-label="Sebelumnya" onClick={(e) => { e.stopPropagation(); geser(-1); }}
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors">
              <ChevronLeft size={24} />
            </button>
            <button type="button" aria-label="Berikutnya" onClick={(e) => { e.stopPropagation(); geser(1); }}
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors">
              <ChevronRight size={24} />
            </button>
          </>
        )}
      </div>

      {/* Deretan thumbnail */}
      {n > 1 && (
        <div className="px-4 py-3 overflow-x-auto" onClick={(e) => e.stopPropagation()}>
          <div className="flex gap-2 w-max mx-auto">
            {items.map((t, i) => (
              <button
                key={i}
                ref={i === index ? thumbAktif : undefined}
                type="button"
                onClick={() => onChange(i)}
                className={cn(
                  "relative w-14 h-14 shrink-0 rounded-lg overflow-hidden border-2 transition-all",
                  i === index ? "border-white opacity-100" : "border-transparent opacity-50 hover:opacity-90"
                )}
              >
                {t.type === "image" ? (
                  <img src={t.src} alt="" loading="lazy" className="w-full h-full object-cover" />
                ) : (
                  <span className="w-full h-full bg-slate-800 flex items-center justify-center">
                    <Play size={16} className="text-white" fill="currentColor" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
