import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useEffect, ReactNode } from "react";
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

export function DataTable<T>({ columns, data, searchPlaceholder, searchKey, isLoading, resetKey, onRowClick }: DataTableProps<T>) {
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  useEffect(() => { setCurrentPage(1); }, [resetKey]);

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
    <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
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

      <div className="overflow-x-auto">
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
        <div className="p-4 border-t flex items-center justify-between">
          <span className="text-sm text-slate-500">Menampilkan {startIndex + 1} - {Math.min(startIndex + itemsPerPage, filteredData.length)} dari {filteredData.length} data</span>
          <div className="flex gap-2">
            <Button 
                variant="outline" 
                size="sm" 
                disabled={page === 1}
                onClick={() => setCurrentPage(page - 1)}
            >
              <ChevronLeft size={16} className="mr-1" /> Sebelum
            </Button>
            <Button 
                variant="outline" 
                size="sm"
                disabled={page === totalPages}
                onClick={() => setCurrentPage(page + 1)}
            >
              Lanjut <ChevronRight size={16} className="ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
