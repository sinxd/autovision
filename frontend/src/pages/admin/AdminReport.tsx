import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { InputTanggal } from "@/components/shared/InputTanggal";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  ArrowDownCircle, ArrowUpCircle, Scale, Landmark, Loader2, Download, Clock, Undo2, Wallet, Info,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { toast } from "sonner";
import { cn, formatTanggalJam } from "@/lib/utils";

// Pembukuan (menggantikan Laporan Transaksi): uang masuk & keluar per periode,
// kewajiban yang belum dibayar, dan pendapatan bersih. Data dari GET /admin/pembukuan.

const rupiah = (n: number) => `Rp ${Math.round(Number(n || 0)).toLocaleString("id-ID")}`;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const PRESET = [
  { kunci: "bulan_ini", label: "Bulan ini" },
  { kunci: "bulan_lalu", label: "Bulan lalu" },
  { kunci: "3_bulan", label: "3 bulan" },
  { kunci: "tahun_ini", label: "Tahun ini" },
] as const;

function rentangPreset(kunci: string) {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  if (kunci === "bulan_lalu") return { dari: ymd(new Date(y, m - 1, 1)), sampai: ymd(new Date(y, m, 0)) };
  if (kunci === "3_bulan") return { dari: ymd(new Date(y, m - 2, 1)), sampai: ymd(now) };
  if (kunci === "tahun_ini") return { dari: `${y}-01-01`, sampai: ymd(now) };
  return { dari: ymd(new Date(y, m, 1)), sampai: ymd(now) };
}

const JENIS: Record<string, { label: string; kelas: string }> = {
  pembayaran: { label: "Pembayaran", kelas: "bg-green-50 text-green-700 ring-green-200" },
  refund: { label: "Refund", kelas: "bg-rose-50 text-rose-700 ring-rose-200" },
  pencairan: { label: "Pencairan", kelas: "bg-amber-50 text-amber-700 ring-amber-200" },
};

export default function AdminReport() {
  const [periode, setPeriode] = useState(rentangPreset("bulan_ini"));
  const [preset, setPreset] = useState<string>("bulan_ini");
  const [tanpaSimulasi, setTanpaSimulasi] = useState(false);
  const [arah, setArah] = useState<"semua" | "masuk" | "keluar">("semua");
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mengunduh, setMengunduh] = useState(false);

  const params = { dari: periode.dari, sampai: periode.sampai, ...(tanpaSimulasi ? { tanpa_simulasi: "1" } : {}) };

  useEffect(() => {
    let batal = false;
    setIsLoading(true);
    api.get("/admin/pembukuan", { params })
      .then((res) => { if (!batal) setData(res.data); })
      .catch(() => toast.error("Gagal memuat pembukuan."))
      .finally(() => { if (!batal) setIsLoading(false); });
    return () => { batal = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periode.dari, periode.sampai, tanpaSimulasi]);

  const pilihPreset = (kunci: string) => { setPreset(kunci); setPeriode(rentangPreset(kunci)); };
  const ubahTanggal = (k: "dari" | "sampai", v: string) => { if (!v) return; setPreset(""); setPeriode((p) => ({ ...p, [k]: v })); };

  const unduhExcel = async () => {
    setMengunduh(true);
    try {
      const res = await api.get("/admin/pembukuan/excel", { params, responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Pembukuan_AutoVision_${periode.dari}_${periode.sampai}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error("Gagal mengunduh Excel.");
    } finally {
      setMengunduh(false);
    }
  };

  const r = data?.ringkasan;
  const k = data?.kewajiban;
  const riwayat = useMemo(() => (data?.riwayat || [])
    .filter((x: any) => arah === "semua" || x.arah === arah)
    .map((x: any) => ({ ...x, _cari: [x.rujukan, x.pihak, x.keterangan].join(" ") })), [data, arah]);

  const columns = [
    { header: "Tanggal", accessorKey: "tanggal", cell: (x: any) => <span className="whitespace-nowrap text-slate-600">{formatTanggalJam(x.tanggal, { short: true })}</span> },
    {
      header: "Jenis", accessorKey: "jenis",
      cell: (x: any) => (
        <div className="flex flex-col items-start gap-1">
          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold ring-1", JENIS[x.jenis]?.kelas)}>{JENIS[x.jenis]?.label}</span>
          {x.simulasi && <span className="text-[10px] font-semibold text-slate-400">Simulasi</span>}
        </div>
      ),
    },
    {
      header: "Rujukan", accessorKey: "rujukan",
      cell: (x: any) => x.booking_id
        ? <Link to={`/admin/bookings/${x.booking_id}`} className="font-bold text-blue-600 hover:underline">{x.rujukan}</Link>
        : <Link to="/admin/claims" className="font-bold text-slate-700 hover:underline">{x.rujukan}</Link>,
    },
    { header: "Pihak", accessorKey: "pihak" },
    { header: "Keterangan", accessorKey: "keterangan", cell: (x: any) => <span className="text-slate-500">{x.keterangan}</span> },
    {
      header: "Nominal", accessorKey: "nominal",
      cell: (x: any) => (
        <span className={cn("whitespace-nowrap font-bold", x.arah === "masuk" ? "text-green-700" : "text-rose-700")}>
          {x.arah === "masuk" ? "+ " : "− "}{rupiah(x.nominal)}
        </span>
      ),
    },
  ];

  const Kartu = ({ ikon: Ikon, judul, nilai, sub, kelasIkon }: any) => (
    <Card className="border-none shadow-sm">
      <CardContent className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className={cn("rounded-lg p-2", kelasIkon)}><Ikon size={18} /></span>
          <p className="text-sm font-semibold text-slate-500">{judul}</p>
        </div>
        <p className="text-2xl font-black tracking-tight text-slate-900">{nilai}</p>
        {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
      </CardContent>
    </Card>
  );

  return (
    <AdminLayout>
      <PageHeader title="Pembukuan" subtitle="Uang masuk dan keluar, kewajiban yang belum dibayar, dan pendapatan bersih AutoVision." />

      {/* Filter periode */}
      <Card className="mb-6 border-none shadow-sm">
        <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {PRESET.map((p) => (
                <Button key={p.kunci} size="sm" variant={preset === p.kunci ? "default" : "outline"}
                  className={cn("rounded-full", preset === p.kunci && "bg-blue-600")} onClick={() => pilihPreset(p.kunci)}>
                  {p.label}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <div className="w-40"><InputTanggal value={periode.dari} max={periode.sampai} onChange={(v) => ubahTanggal("dari", v)} /></div>
              <span>sampai</span>
              <div className="w-40"><InputTanggal value={periode.sampai} min={periode.dari} onChange={(v) => ubahTanggal("sampai", v)} /></div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <Switch checked={tanpaSimulasi} onCheckedChange={(v: boolean) => setTanpaSimulasi(v)} />
              Sembunyikan transaksi simulasi
            </label>
            <Button onClick={unduhExcel} disabled={mengunduh || isLoading} className="gap-2 rounded-xl bg-green-700 hover:bg-green-800">
              {mengunduh ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Unduh Excel
            </Button>
          </div>
        </CardContent>
      </Card>

      {isLoading && !data ? (
        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-blue-600" size={48} /></div>
      ) : data && (
        <div className={cn("space-y-6 transition-opacity", isLoading && "opacity-60")}>
          {/* Ringkasan periode */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kartu ikon={ArrowDownCircle} kelasIkon="bg-green-50 text-green-600" judul="Uang Masuk"
              nilai={rupiah(r.masuk)} sub={`${r.jumlah_pembayaran} pembayaran customer`} />
            <Kartu ikon={ArrowUpCircle} kelasIkon="bg-rose-50 text-rose-600" judul="Uang Keluar"
              nilai={rupiah(r.keluar)} sub={`Refund ${rupiah(r.keluar_refund)} · Pencairan ${rupiah(r.keluar_pencairan)}`} />
            <Kartu ikon={Scale} kelasIkon="bg-slate-100 text-slate-600" judul="Selisih Kas"
              nilai={rupiah(r.selisih_kas)} sub="Uang masuk − uang keluar" />
            <Kartu ikon={Landmark} kelasIkon="bg-blue-50 text-blue-600" judul="Pendapatan Bersih"
              nilai={rupiah(r.pendapatan_bersih)} sub={`Masuk − refund ${rupiah(r.refund_diakui)} − fee inspektor ${rupiah(r.fee_inspektor)}`} />
          </div>

          {/* Kewajiban saat ini */}
          <Card className="border-none shadow-sm">
            <CardContent className="p-5">
              <p className="font-bold text-slate-900">Kewajiban yang Belum Dibayar</p>
              <p className="mb-4 text-xs text-slate-500">Keadaan saat ini, tidak mengikuti periode di atas.</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Link to="/admin/refunds" className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-300">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-500"><Undo2 size={16} /> Refund belum ditransfer</p>
                  <p className="mt-1 text-xl font-black text-slate-900">{rupiah(k.refund_menunggu.nominal)}</p>
                  <p className="text-xs text-slate-500">{k.refund_menunggu.jumlah} permintaan</p>
                </Link>
                <Link to="/admin/claims" className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-300">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-500"><Clock size={16} /> Pencairan menunggu</p>
                  <p className="mt-1 text-xl font-black text-slate-900">{rupiah(k.pencairan_menunggu.nominal)}</p>
                  <p className="text-xs text-slate-500">{k.pencairan_menunggu.jumlah} pengajuan inspektor</p>
                </Link>
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-500"><Wallet size={16} /> Saldo inspektor belum dicairkan</p>
                  <p className="mt-1 text-xl font-black text-slate-900">{rupiah(k.saldo_inspektor.nominal)}</p>
                  {k.saldo_inspektor.rincian.length === 0 ? (
                    <p className="text-xs text-slate-500">Tidak ada</p>
                  ) : (
                    <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
                      {k.saldo_inspektor.rincian.slice(0, 4).map((s: any) => (
                        <li key={s.id} className="flex justify-between gap-2">
                          <span className="truncate">{s.nama}</span>
                          <span className="whitespace-nowrap">{rupiah(s.saldo)}{s.diajukan > 0 && ` (diajukan ${rupiah(s.diajukan)})`}</span>
                        </li>
                      ))}
                      {k.saldo_inspektor.rincian.length > 4 && <li>+{k.saldo_inspektor.rincian.length - 4} inspektor lain</li>}
                    </ul>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Riwayat */}
          <Card className="border-none shadow-sm">
            <CardContent className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="font-bold text-slate-900">Riwayat Uang Masuk &amp; Keluar</p>
                <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
                  {(["semua", "masuk", "keluar"] as const).map((a) => (
                    <button key={a} onClick={() => setArah(a)}
                      className={cn("rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition",
                        arah === a ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}>
                      {a}
                    </button>
                  ))}
                </div>
              </div>
              <DataTable columns={columns} data={riwayat} searchKey="_cari"
                searchPlaceholder="Cari nomor booking, nama, atau rekening…" resetKey={`${arah}-${periode.dari}-${periode.sampai}`} />
            </CardContent>
          </Card>

          <p className="flex items-start gap-2 text-xs text-slate-400">
            <Info size={14} className="mt-0.5 shrink-0" />
            Pendapatan bersih dihitung dari pembayaran dikurangi refund yang wajib dikembalikan dan fee inspektor pada periode tersebut.
            Biaya layanan Midtrans tidak termasuk. Transaksi simulasi berasal dari tombol pembayaran simulasi saat Mode Sandbox aktif.
          </p>
        </div>
      )}
    </AdminLayout>
  );
}
