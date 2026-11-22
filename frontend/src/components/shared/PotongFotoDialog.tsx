import { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Memotong foto profil sebelum diunggah: foto digeser untuk mengatur posisi dan
 * diperbesar lewat slider (atau roda mouse). Area yang dipakai berbentuk persegi,
 * ditampilkan dengan bingkai lingkaran seperti foto profil di website.
 * Hasilnya JPEG 512 x 512 piksel.
 */
const AREA = 280;      // ukuran area potong di layar (px)
const HASIL = 512;     // ukuran foto hasil (px)
const ZOOM_MAKS = 4;

export function PotongFotoDialog({ file, onBatal, onSelesai }: {
  file: File | null;
  onBatal: () => void;
  onSelesai: (hasil: File) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });   // posisi pojok kiri atas foto di dalam area
  const geser = useRef<{ id: number; x: number; y: number } | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);

  // Muat foto yang dipilih.
  useEffect(() => {
    setImg(null);
    if (!file) { setSrc(null); return; }
    const url = URL.createObjectURL(file);
    setSrc(url);
    const el = new Image();
    el.onload = () => {
      setImg(el);
      setZoom(1);
      const s = skalaDasar(el);
      setPos({ x: (AREA - el.naturalWidth * s) / 2, y: (AREA - el.naturalHeight * s) / 2 });
    };
    el.onerror = () => {
      toast.error("Foto tidak bisa dibuka. Gunakan foto berformat JPG atau PNG.");
      onBatal();
    };
    el.src = url;
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  const skalaDasar = (el: HTMLImageElement) => Math.max(AREA / el.naturalWidth, AREA / el.naturalHeight);
  const skala = img ? skalaDasar(img) * zoom : 1;
  const lebar = img ? img.naturalWidth * skala : 0;
  const tinggi = img ? img.naturalHeight * skala : 0;

  // Foto selalu menutupi seluruh area (tidak ada bagian kosong).
  const batasi = (p: { x: number; y: number }, w = lebar, h = tinggi) => ({
    x: Math.min(0, Math.max(AREA - w, p.x)),
    y: Math.min(0, Math.max(AREA - h, p.y)),
  });

  // Ubah zoom dengan titik tengah area tetap di tempat.
  const ubahZoom = (z: number) => {
    if (!img) return;
    const zBaru = Math.min(ZOOM_MAKS, Math.max(1, z));
    const sLama = skala;
    const sBaru = skalaDasar(img) * zBaru;
    const cx = (AREA / 2 - pos.x) / sLama;
    const cy = (AREA / 2 - pos.y) / sLama;
    setZoom(zBaru);
    setPos(batasi({ x: AREA / 2 - cx * sBaru, y: AREA / 2 - cy * sBaru },
      img.naturalWidth * sBaru, img.naturalHeight * sBaru));
  };

  // Roda mouse untuk zoom (listener non-pasif agar halaman tidak ikut tergulir).
  const ubahZoomRef = useRef(ubahZoom);
  ubahZoomRef.current = ubahZoom;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const roda = (e: WheelEvent) => { e.preventDefault(); ubahZoomRef.current(zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); };
    el.addEventListener("wheel", roda, { passive: false });
    return () => el.removeEventListener("wheel", roda);
  }, [img]);

  const simpan = () => {
    if (!img || !file) return;
    const canvas = document.createElement("canvas");
    canvas.width = HASIL;
    canvas.height = HASIL;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";                       // latar putih untuk PNG transparan
    ctx.fillRect(0, 0, HASIL, HASIL);
    ctx.drawImage(img, -pos.x / skala, -pos.y / skala, AREA / skala, AREA / skala, 0, 0, HASIL, HASIL);
    canvas.toBlob((blob) => {
      if (!blob) { toast.error("Gagal memotong foto."); return; }
      onSelesai(new File([blob], "avatar.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.9);
  };

  return (
    <Dialog open={!!file} onOpenChange={(o) => { if (!o) onBatal(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Atur Foto Profil</DialogTitle>
          <p className="text-sm text-muted-foreground">Geser foto untuk mengatur posisi, lalu atur besar kecilnya.</p>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4">
          <div
            ref={areaRef}
            className="relative touch-none select-none overflow-hidden rounded-xl bg-slate-900 cursor-grab active:cursor-grabbing"
            style={{ width: AREA, height: AREA }}
            onPointerDown={(e) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              geser.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              const g = geser.current;
              if (!g || g.id !== e.pointerId) return;
              const dx = e.clientX - g.x, dy = e.clientY - g.y;
              geser.current = { id: g.id, x: e.clientX, y: e.clientY };
              setPos((p) => batasi({ x: p.x + dx, y: p.y + dy }));
            }}
            onPointerUp={() => { geser.current = null; }}
            onPointerCancel={() => { geser.current = null; }}
          >
            {src && img && (
              <img src={src} alt="" draggable={false} className="pointer-events-none absolute max-w-none"
                style={{ left: pos.x, top: pos.y, width: lebar, height: tinggi }} />
            )}
            {/* Bingkai lingkaran: bagian di luar lingkaran digelapkan */}
            <div className="pointer-events-none absolute inset-0 rounded-full"
              style={{ boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.55)" }} />
            <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/80" />
          </div>

          <div className="flex w-full items-center gap-3 px-1">
            <button type="button" aria-label="Perkecil" onClick={() => ubahZoom(zoom - 0.2)} className="text-slate-500 hover:text-slate-800">
              <ZoomOut size={18} />
            </button>
            <input type="range" min={1} max={ZOOM_MAKS} step={0.01} value={zoom} aria-label="Perbesar foto"
              onChange={(e) => ubahZoom(Number(e.target.value))} className="flex-1 accent-blue-600" />
            <button type="button" aria-label="Perbesar" onClick={() => ubahZoom(zoom + 0.2)} className="text-slate-500 hover:text-slate-800">
              <ZoomIn size={18} />
            </button>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onBatal}>Batal</Button>
          <Button type="button" onClick={simpan} disabled={!img} className="bg-blue-600 hover:bg-blue-700">Gunakan Foto</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
