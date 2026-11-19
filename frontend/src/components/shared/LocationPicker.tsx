import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

// Komponen pemilih lokasi berbasis Leaflet + OpenStreetMap (GRATIS, tanpa API key).
// Leaflet dimuat dari CDN sekali saja, jadi tidak perlu install paket tambahan.
// User klik di peta untuk menaruh pin; koordinat dikirim lewat onChange.

declare global { interface Window { L?: any } }

const LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";

function loadLeaflet(): Promise<any> {
  return new Promise((resolve, reject) => {
    if (window.L) return resolve(window.L);
    if (!document.querySelector(`link[href="${LEAFLET_CSS}"]`)) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = LEAFLET_CSS;
      document.head.appendChild(link);
    }
    const existing = document.querySelector(`script[src="${LEAFLET_JS}"]`) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve(window.L));
      if (window.L) resolve(window.L);
      return;
    }
    const script = document.createElement("script");
    script.src = LEAFLET_JS;
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = () => reject(new Error("Gagal memuat peta"));
    document.body.appendChild(script);
  });
}

interface Props {
  latitude?: number | null;
  longitude?: number | null;
  onChange: (lat: number, lng: number) => void;
}

// Default: Surabaya
const DEFAULT_CENTER: [number, number] = [-7.2575, 112.7521];

export default function LocationPicker({ latitude, longitude, onChange }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapObj = useRef<any>(null);
  const markerObj = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState(false);
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const suppressRef = useRef(false);

  // Pindahkan peta + pin ke koordinat tertentu (dipakai pencarian & lokasi saya)
  const moveTo = (lat: number, lng: number, zoom = 16) => {
    if (mapObj.current && window.L) {
      mapObj.current.setView([lat, lng], zoom);
      if (markerObj.current) {
        markerObj.current.setLatLng([lat, lng]);
      } else {
        markerObj.current = window.L.marker([lat, lng], { draggable: true }).addTo(mapObj.current);
        markerObj.current.on("dragend", () => {
          const p = markerObj.current.getLatLng();
          onChange(Number(p.lat.toFixed(7)), Number(p.lng.toFixed(7)));
        });
      }
    }
    onChange(Number(lat.toFixed(7)), Number(lng.toFixed(7)));
  };

  // Cari nama tempat -> koordinat (Nominatim OpenStreetMap, gratis tanpa API key)
  const doSearch = async () => {
    if (!q.trim() || searching) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      if (data && data[0]) {
        moveTo(parseFloat(data[0].lat), parseFloat(data[0].lon), 13);
      } else {
        toast.error("Lokasi tidak ditemukan. Coba kata kunci lain (mis. 'Bandung' atau 'Jl. Asia Afrika Bandung').");
      }
    } catch {
      toast.error("Pencarian gagal. Periksa koneksi internet.");
    } finally {
      setSearching(false);
    }
  };

  // Autocomplete: tampilkan saran tempat saat mengetik (Nominatim, gratis)
  useEffect(() => {
    if (suppressRef.current) { suppressRef.current = false; return; }
    const query = q.trim();
    if (query.length < 3) { setSuggestions([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&addressdetails=0&q=${encodeURIComponent(query)}`
        );
        const data = await res.json();
        setSuggestions(Array.isArray(data) ? data : []);
      } catch { setSuggestions([]); }
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const pickSuggestion = (item: any) => {
    suppressRef.current = true;
    setQ(item.display_name);
    setSuggestions([]);
    moveTo(parseFloat(item.lat), parseFloat(item.lon), 16);
  };

  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !mapRef.current || mapObj.current) return;
        const start: [number, number] =
          latitude && longitude ? [latitude, longitude] : DEFAULT_CENTER;
        const map = L.map(mapRef.current).setView(start, latitude && longitude ? 16 : 12);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap",
          maxZoom: 19,
        }).addTo(map);

        const placeMarker = (lat: number, lng: number) => {
          if (markerObj.current) {
            markerObj.current.setLatLng([lat, lng]);
          } else {
            markerObj.current = L.marker([lat, lng], { draggable: true }).addTo(map);
            markerObj.current.on("dragend", () => {
              const p = markerObj.current.getLatLng();
              onChange(Number(p.lat.toFixed(7)), Number(p.lng.toFixed(7)));
            });
          }
        };

        if (latitude && longitude) placeMarker(latitude, longitude);

        map.on("click", (e: any) => {
          placeMarker(e.latlng.lat, e.latlng.lng);
          onChange(Number(e.latlng.lat.toFixed(7)), Number(e.latlng.lng.toFixed(7)));
        });

        mapObj.current = map;
        setReady(true);
        // perbaiki ukuran setelah render
        setTimeout(() => map.invalidateSize(), 200);
      })
      .catch(() => setErr(true));
    return () => {
      cancelled = true;
      if (mapObj.current) {
        mapObj.current.remove();
        mapObj.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const useMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      moveTo(pos.coords.latitude, pos.coords.longitude, 16);
    });
  };

  if (err) {
    return (
      <div className="text-sm text-red-500 bg-red-50 rounded-xl p-3">
        Peta gagal dimuat. Pastikan ada koneksi internet.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Cari lokasi -> pin pindah otomatis */}
      <div className="relative">
        <div className="flex gap-2">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setSuggestions([]); doSearch(); } }}
            placeholder="Cari lokasi (mis. ISTTS, Bandung, Jl. Asia Afrika...)"
            className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <button
            type="button"
            onClick={() => { setSuggestions([]); doSearch(); }}
            disabled={searching}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {searching ? "Mencari…" : "Cari"}
          </button>
        </div>
        {suggestions.length > 0 && (
          <ul className="absolute z-[500] left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-auto">
            {suggestions.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => pickSuggestion(s)}
                  className="w-full text-left px-4 py-2 text-sm hover:bg-blue-50 border-b border-slate-100 last:border-0"
                >
                  <span className="line-clamp-2">{s.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div
        ref={mapRef}
        className="w-full h-64 rounded-xl overflow-hidden border border-slate-200 z-0"
        style={{ background: "#e5e7eb" }}
      />
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-slate-400">
          Klik pada peta untuk menandai lokasi kendaraan (bisa digeser).
        </p>
        <button
          type="button"
          onClick={useMyLocation}
          className="text-[11px] font-semibold text-blue-600 hover:text-blue-700"
        >
          Gunakan lokasi saya
        </button>
      </div>
      {latitude && longitude && (
        <p className="text-[11px] text-slate-500">
          Koordinat: {latitude}, {longitude}
        </p>
      )}
      {!ready && <p className="text-[11px] text-slate-400">Memuat peta…</p>}
    </div>
  );
}
