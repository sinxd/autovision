import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useEffect, useRef, ReactNode, isValidElement } from "react";
import { Skeleton } from "@/components/ui/skeleton";

interface DataTableProps<T> {
  columns: {
    // Boleh berupa elemen (mis. tombol urutkan / menu filter di judul kolom).
    header: ReactNode;
    accessorKey: keyof T | string;
    cell?: (item: T) => ReactNode;
  }[];
  data: T[];
  searchPlaceholder?: string;
  searchKey?: keyof T | string;
  isLoading?: boolean;
  // Bila nilainya berubah (filter/urutan di halaman induk berganti),
  // tabel kembali ke halaman 1.
  resetKey?: string;
  // Opsional: baris dapat diklik (mis. membuka halaman detail).
  onRowClick?: (item: T) => void;
}

// Label kolom dalam bentuk teks, dipakai pada tampilan kartu (HP). Judul kolom yang
// berupa menu (JudulMenu) membawa teksnya di prop `label`.
const labelKolom = (header: ReactNode): string => {
  if (typeof header === "string") return header;
  if (isValidElement(header) && typeof (header.props as any)?.label === "string") return (header.props as any).label;
  return "";
};

export function DataTable<T>({ columns, data, searchPlaceholder, searchKey, isLoading, resetKey, onRowClick }: DataTableProps<T>) {
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  useEffect(() => { setCurrentPage(1); }, [resetKey]);

  // Tombol Sebelum/Lanjut: gulir ke bagian atas tabel (bukan ke atas halaman) bila
  // bagian atasnya sudah tidak terlihat, supaya baris pertama langsung tampak.
  const kotakRef = useRef<HTMLDivElement>(null);
  const gulirSetelahPindah = useRef(false);
  const pindahHalaman = (n: number) => { gulirSetelahPindah.current = true; setCurrentPage(n); };
  useEffect(() => {
    if (!gulirSetelahPindah.current) return;
    gulirSetelahPindah.current = false;
    const el = kotakRef.current;
    if (!el) return;
    let area = el.parentElement;
    while (area && !(/(auto|scroll)/.test(getComputedStyle(area).overflowY) && area.scrollHeight > area.clientHeight)) {
      area = area.parentElement;
    }
    const atasTabel = el.getBoundingClientRect().top;
    if (area) {
      const atasArea = area.getBoundingClientRect().top;
      if (atasTabel < atasArea) area.scrollBy({ top: atasTabel - atasArea - 16, behavior: "smooth" });
    } else if (atasTabel < 80) {
      window.scrollBy({ top: atasTabel - 80, behavior: "smooth" }); // 80 = tinggi header lengket + jarak
    }
  }, [currentPage]);

  const filteredData = data.filter((item) => {
    if (!searchTerm || !searchKey) return true;
    const value = String((item as any)[searchKey] ?? "").toLowerCase();
    return value.includes(searchTerm.trim().toLowerCase());
  });

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  // Jaga agar halaman aktif tidak melewati jumlah halaman setelah data menyusut.
  const page = Math.min(currentPage, Math.max(1, totalPages));
  const startIndex = (page - 1) * itemsPerPage;
  const paginatedData = filteredData.slice(startIndex, startIndex + itemsPerPage);

  return (
    <div ref={kotakRef} className="bg-white rounded-xl shadow-sm border overflow-hidden">
      <div className="p-4 border-b flex items-center justify-between gap-4">
        <div className="relative max-w-xs w-full">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input 
            placeholder={searchPlaceholder || "Cari..."} 
            className="pl-10"
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
          />
        </div>
      </div>

      {/* ── Tampilan HP (< 768px): setiap baris menjadi kartu agar tidak perlu geser ke samping ── */}
      {columns.some((c) => typeof c.header !== "string" && isValidElement(c.header)) && (
        // Menu urut/saring yang biasanya ada di judul kolom tetap tersedia di HP.
        <div className="md:hidden px-4 py-3 border-b flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Urut &amp; saring</span>
          {columns.filter((c) => typeof c.header !== "string" && isValidElement(c.header)).map((c, i) => (
            <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-semibold text-slate-700">{c.header}</div>
          ))}
        </div>
      )}
      <div className="md:hidden divide-y">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="p-4 space-y-2"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-1/2" /></div>
          ))
        ) : paginatedData.length > 0 ? (
          paginatedData.map((item, idx) => {
            const isi = (col: (typeof columns)[number]) => (col.cell ? col.cell(item) : String((item as any)[col.accessorKey] ?? "-"));
            const aksi = columns.filter((c) => /^aksi$/i.test(labelKolom(c.header).trim()));
            const lain = columns.filter((c) => !aksi.includes(c));
            const [judul, ...rinci] = lain;
            return (
              <div key={idx} className={`p-4 space-y-3 ${onRowClick ? 'cursor-pointer active:bg-slate-50' : ''}`}
                   onClick={onRowClick ? () => onRowClick(item) : undefined}>
                {judul && <div className="min-w-0">{isi(judul)}</div>}
                {rinci.length > 0 && (
                  <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2 text-sm">
                    {rinci.map((col, i) => (
                      <div key={i} className="contents">
                        <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400 pt-0.5">{labelKolom(col.header) || "\u00a0"}</dt>
                        <dd className="min-w-0 break-words">{isi(col)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {aksi.map((col, i) => (
                  <div key={i} className="pt-1 flex flex-wrap gap-2">{isi(col)}</div>
                ))}
              </div>
            );
          })
        ) : (
          <div className="text-center py-12 text-slate-500">Data tidak ditemukan</div>
        )}
      </div>

      {/* ── Tampilan layar lebar: tabel ── */}
      <div className="hidden md:block overflow-x-auto">
        <Table>
          <TableHeader className="bg-slate-50/50">
            <TableRow>
              {columns.map((col, idx) => (
                <TableHead key={idx} className="font-bold py-4 whitespace-nowrap">{col.header}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                        {columns.map((_, j) => (
                            <TableCell key={j}>
                                <Skeleton className="h-5 w-full" />
                            </TableCell>
                        ))}
                    </TableRow>
                ))
            ) : paginatedData.length > 0 ? (
              paginatedData.map((item, idx) => (
                <TableRow
                  key={idx}
                  className={`hover:bg-slate-50/50 transition-colors ${onRowClick ? 'cursor-pointer' : ''}`}
                  onClick={onRowClick ? () => onRowClick(item) : undefined}
                >
                  {columns.map((col, colIdx) => (
                    <TableCell key={colIdx} className="py-4">
                      {col.cell ? col.cell(item) : String(item[col.accessorKey as keyof T] || "-")}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center py-12 text-slate-500">
                  Data tidak ditemukan
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="p-4 border-t flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-sm text-slate-500">Menampilkan {startIndex + 1} - {Math.min(startIndex + itemsPerPage, filteredData.length)} dari {filteredData.length} data</span>
          <div className="flex gap-2">
            <Button 
                variant="outline" 
                size="sm" 
                disabled={page === 1}
                onClick={() => pindahHalaman(page - 1)}
            >
              <ChevronLeft size={16} className="mr-1" /> Sebelum
            </Button>
            <Button 
                variant="outline" 
                size="sm"
                disabled={page === totalPages}
                onClick={() => pindahHalaman(page + 1)}
            >
              Lanjut <ChevronRight size={16} className="ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
