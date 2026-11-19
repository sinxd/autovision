import { ArrowUpDown, ArrowUp, ArrowDown, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Satu bagian di dalam menu judul kolom, mis. "Urutkan" atau "Kota".
// opsi = daftar [nilai, label]. Nilai 'all' / 'default' dianggap tidak aktif.
export type BagianMenu = {
  judul: string;
  nilai: string;
  ubah: (v: string) => void;
  opsi: [string, string][];
};

const NETRAL = ["all", "default"];

/**
 * Judul kolom tabel yang bisa diklik untuk membuka menu urutkan / saring.
 * Pilihan yang sedang aktif ditampilkan kecil di samping judul.
 */
export function JudulMenu({ label, bagian }: { label: string; bagian: BagianMenu[] }) {
  const aktif = bagian
    .filter((s) => !NETRAL.includes(s.nilai))
    .map((s) => s.opsi.find((o) => o[0] === s.nilai)?.[1] || s.nilai);
  const urut = bagian.find((s) => s.judul === "Urutkan");
  const Ikon = urut
    ? NETRAL.includes(urut.nilai) ? ArrowUpDown : urut.nilai.endsWith("_desc") ? ArrowDown : ArrowUp
    : Filter;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={`Urutkan / saring ${label.toLowerCase()}`}
          className={cn(
            "inline-flex items-center gap-1.5 font-bold hover:text-blue-600 transition-colors",
            aktif.length > 0 && "text-blue-600"
          )}
        >
          {label}
          <Ikon size={13} className={aktif.length > 0 ? "" : "text-slate-400"} />
          {aktif.length > 0 && (
            <span className="text-[10px] font-semibold max-w-[9rem] truncate">{aktif.join(" · ")}</span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        {bagian.map((s, i) => (
          <div key={s.judul}>
            {i > 0 && <DropdownMenuSeparator />}
            {/* Label wajib berada di dalam Group (aturan Base UI). */}
            <DropdownMenuGroup>
              <DropdownMenuLabel>{s.judul}</DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuRadioGroup value={s.nilai} onValueChange={(v: any) => s.ubah(String(v))}>
              {s.opsi.map(([v, l]) => (
                <DropdownMenuRadioItem key={v} value={v} closeOnClick>
                  {l}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
