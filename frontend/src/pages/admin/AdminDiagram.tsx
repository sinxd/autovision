import { useEffect, useRef, useState } from "react";
import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import api, { getFileUrl } from "@/lib/api";
import { toast } from "sonner";
import { Loader2, Upload, ImageIcon, RotateCcw, Car, Bike } from "lucide-react";

const SAMPLE_POINTS = [{ x: 30, y: 35 }, { x: 60, y: 50 }, { x: 75, y: 25 }];

const VIEWS: { key: string; label: string }[] = [
  { key: "atas", label: "Atas" },
  { key: "depan", label: "Depan" },
  { key: "belakang", label: "Belakang" },
  { key: "kiri", label: "Kiri" },
  { key: "kanan", label: "Kanan" },
];
const CAR_TYPES: [string, string][] = [
  ["mobil", "Umum (semua mobil)"],
  ["sedan", "Sedan"], ["suv", "SUV"], ["mpv", "MPV/Van"],
  ["lcgc", "LCGC/City Car"], ["komersial", "Komersial"], ["premium", "Premium"],
];
const MOTOR_TYPES: [string, string][] = [
  ["motor", "Umum (semua motor)"],
  ["matic", "Matic"], ["bebek", "Bebek"], ["trail", "Trail"], ["sport", "Sport"],
];

function DiagramCard({
  settingKey, label, value, onUpdate,
}: { settingKey: string; label: string; value: string; onUpdate: (v: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("inspection_image", file);

      // Tahap 1 — unggah berkas gambar
      let filePath = "";
      try {
        const up = await api.post("/inspections/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
        filePath = up?.data?.filePath || "";
      } catch (e: any) {
        console.error("[diagram] gagal UNGGAH berkas:", settingKey, e?.response?.status, e?.response?.data);
        toast.error(`Gagal mengunggah berkas: ${e?.response?.data?.message || e.message}`);
        return;
      }
      if (!filePath) {
        console.error("[diagram] server tidak mengembalikan filePath untuk", settingKey);
        toast.error("Berkas terunggah, tetapi server tidak mengembalikan lokasi file.");
        return;
      }

      // Tahap 2 — simpan lokasi gambar ke pengaturan
      try {
        await api.put("/master/settings", { key: settingKey, value: filePath });
      } catch (e: any) {
        console.error("[diagram] gagal SIMPAN pengaturan:", settingKey, e?.response?.status, e?.response?.data);
        toast.error(`Gambar terunggah, tetapi gagal disimpan: ${e?.response?.data?.message || e.message}`);
        return;
      }

      // Tahap 3 — pastikan benar-benar tersimpan di server (bukan hanya di layar)
      try {
        const cek = await api.get("/master/settings");
        if (!cek?.data?.[settingKey]) {
          console.error("[diagram] nilai tidak ditemukan setelah disimpan:", settingKey, cek?.data);
          toast.error(`Tersimpan tetapi tidak terbaca kembali (${settingKey}). Cek console.`);
          return;
        }
      } catch { /* verifikasi opsional; abaikan bila gagal */ }

      onUpdate(filePath);
      toast.success(`Diagram ${label} diperbarui.`);
    } catch (e: any) {
      console.error("[diagram] error tak terduga:", settingKey, e);
      toast.error(e.response?.data?.message || "Gagal mengunggah diagram.");
    } finally { setUploading(false); }
  };

  const reset = async () => {
    try {
      await api.put("/master/settings", { key: settingKey, value: "" });
      onUpdate("");
      toast.success(`Diagram ${label} dikembalikan ke bawaan.`);
    } catch { toast.error("Gagal mengatur ulang."); }
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-100 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="font-black text-slate-800 text-sm">Tampak {label}</h4>
        {value && <span className="text-[10px] font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded-full">Kustom</span>}
      </div>
      <div className="relative bg-slate-100 rounded-2xl p-3 flex items-center justify-center overflow-hidden">
        <svg viewBox="0 0 400 200" className="w-full">
          {value ? (
            <image href={getFileUrl(value)} x="0" y="0" width="400" height="200" preserveAspectRatio="xMidYMid meet" />
          ) : (
            <>
              <rect x="40" y="50" width="320" height="100" rx="16" fill="white" stroke="#cbd5e1" strokeWidth="2" />
              <text x="200" y="105" textAnchor="middle" fontSize="12" fill="#94a3b8">Bawaan (default)</text>
            </>
          )}
          {SAMPLE_POINTS.map((p, i) => (
            <circle key={i} cx={p.x * 4} cy={p.y * 2} r="6" fill="#ef4444" stroke="white" strokeWidth="1.5" />
          ))}
        </svg>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => inputRef.current?.click()} disabled={uploading}
          className="rounded-xl gap-2 cursor-pointer bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800">
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Unggah
        </Button>
        <input ref={inputRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
        {value && (
          <Button variant="outline" size="sm" onClick={reset} className="rounded-xl gap-2">
            <RotateCcw size={14} /> Default
          </Button>
        )}
      </div>
    </div>
  );
}

export default function AdminDiagram() {
  const [loading, setLoading] = useState(true);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [carType, setCarType] = useState("mobil");
  const [motorType, setMotorType] = useState("motor");

  useEffect(() => {
    api.get("/master/settings")
      .then((res) => setVals(res.data || {}))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const setVal = (key: string, v: string) => setVals(prev => ({ ...prev, [key]: v }));

  const typeSection = (
    kind: "mobil" | "motor",
    types: [string, string][],
    selected: string,
    setSelected: (t: string) => void,
  ) => (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        {kind === "mobil" ? <Car size={22} className="text-blue-600" /> : <Bike size={22} className="text-blue-600" />}
        <h3 className="font-black text-slate-900 text-lg">Diagram {kind === "mobil" ? "Mobil" : "Motor"} — per Tipe</h3>
      </div>
      <div className="flex flex-wrap gap-2">
        {types.map(([t, label]) => {
          const filled = VIEWS.filter(v => vals[`diagram_${t}_${v.key}`]).length;
          return (
            <button key={t} type="button" onClick={() => setSelected(t)}
              className={`px-4 py-2 rounded-full text-sm font-bold transition-all ${selected === t ? "bg-blue-600 text-white shadow" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"}`}>
              {label}{filled > 0 && <span className={`ml-2 text-xs ${selected === t ? "text-blue-100" : "text-green-600"}`}>{filled}/5</span>}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {VIEWS.map(v => {
          const key = `diagram_${selected}_${v.key}`;
          return (
            <DiagramCard key={key} settingKey={key} label={v.label} value={vals[key] || ""} onUpdate={(val) => setVal(key, val)} />
          );
        })}
      </div>
    </div>
  );

  return (
    <AdminLayout>
      <PageHeader
        title="Diagram Bodi Kendaraan"
        subtitle="Atur gambar diagram bodi per TIPE (Sedan, SUV, Matic, Sport, dst.) dan per TAMPAK (atas/depan/belakang/kiri/kanan). Inspektor menandai kerusakan di atas gambar ini."
        icon={ImageIcon}
      />
      {loading ? (
        <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-slate-400" size={28} /></div>
      ) : (
        <div className="space-y-12">
          {typeSection("mobil", CAR_TYPES, carType, setCarType)}
          {typeSection("motor", MOTOR_TYPES, motorType, setMotorType)}
          <p className="text-[11px] text-slate-400 max-w-3xl">
            <b>"Umum"</b> = diagram cadangan yang dipakai untuk SEMUA kendaraan jenis itu bila tipe spesifiknya
            (Sedan/SUV/Matic/Sport, dst.) belum diisi. Urutan pakai: tipe spesifik → Umum → bawaan sistem.
            Disarankan gambar rasio 2:1 (mis. 800×400 px). Angka pada tombol tipe = jumlah tampak yang sudah diisi.
            Setelah mengunggah, muat ulang halaman inspeksi agar gambar terbaru terpakai.
          </p>
        </div>
      )}
    </AdminLayout>
  );
}
