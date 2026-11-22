import { Calendar as CalendarIcon } from "lucide-react";
import { cn, formatTanggal } from "@/lib/utils";

/**
 * Pilihan tanggal yang selalu tampil DD/MM/YYYY.
 * <input type="date"> bawaan menampilkan tanggal sesuai bahasa browser (mis. MM/DD/YYYY di browser
 * berbahasa Inggris), jadi yang terlihat adalah kotak buatan sendiri, sedangkan input aslinya
 * transparan dan menutupi kotak itu. Ketukan/klik langsung mengenai input asli sehingga
 * pemilih tanggal bawaan perangkat terbuka di semua browser, termasuk Safari iPhone
 * (yang tidak membuka kalender lewat showPicker()). Di Chrome desktop, klik pada input
 * tidak otomatis membuka kalender, jadi showPicker() tetap dipanggil.
 * Nilai tetap berformat YYYY-MM-DD seperti sebelumnya.
 */
export function InputTanggal({ value, onChange, min, max, required, disabled, id, placeholder = "Pilih tanggal", className }: {
  value: string;
  onChange: (nilai: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className="group relative">
      <div aria-hidden="true"
        className={cn(
          "flex h-8 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-base md:text-sm transition-colors",
          "group-focus-within:border-ring group-focus-within:ring-3 group-focus-within:ring-ring/50",
          disabled && "cursor-not-allowed opacity-50",
          className
        )}>
        <CalendarIcon size={16} className="shrink-0 text-slate-400" />
        <span className={value ? "text-slate-900" : "font-normal text-muted-foreground"}>{value ? formatTanggal(value) : placeholder}</span>
      </div>
      <input type="date" id={id} aria-label={placeholder} value={value} min={min} max={max}
        required={required} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* sudah terbuka / tidak didukung */ } }}
        // text-base (16px) mencegah Safari iPhone memperbesar halaman saat input disentuh
        className="absolute inset-0 block h-full w-full cursor-pointer appearance-none text-base opacity-0 disabled:cursor-not-allowed" />
    </div>
  );
}
