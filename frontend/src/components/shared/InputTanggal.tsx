import { useRef } from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import { cn, formatTanggal } from "@/lib/utils";

/**
 * Pilihan tanggal yang selalu tampil DD/MM/YYYY.
 * <input type="date"> bawaan menampilkan tanggal sesuai bahasa browser (mis. MM/DD/YYYY di browser
 * berbahasa Inggris), jadi input aslinya disembunyikan dan kalendernya dibuka lewat showPicker().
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
  const ref = useRef<HTMLInputElement>(null);
  const buka = () => {
    const el = ref.current;
    if (!el || disabled) return;
    try { el.showPicker(); } catch { el.focus(); }
  };
  return (
    <div className="relative">
      <button type="button" id={id} onClick={buka} disabled={disabled}
        className={cn(
          "flex h-8 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-base md:text-sm outline-none transition-colors",
          "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}>
        <CalendarIcon size={16} className="shrink-0 text-slate-400" />
        <span className={value ? "text-slate-900" : "font-normal text-muted-foreground"}>{value ? formatTanggal(value) : placeholder}</span>
      </button>
      <input ref={ref} type="date" tabIndex={-1} aria-hidden="true" value={value} min={min} max={max}
        required={required} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
    </div>
  );
}
