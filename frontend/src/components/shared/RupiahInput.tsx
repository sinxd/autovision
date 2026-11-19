import React from "react";
import { Input } from "@/components/ui/input";

interface RupiahInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  value: number;
  onValueChange: (value: number) => void;
  label?: string;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
}

// Nilai 0 ditampilkan kosong agar placeholder terlihat dan pengguna tidak
// perlu menghapus "Rp 0" sebelum mengetik.
const formatRupiah = (val: number) => {
  if (!val) return "";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(val);
};

/**
 * Input nominal Rupiah dengan pemisah ribuan (mis. "Rp 150.000").
 * Tampilan dihitung langsung dari `value` (tanpa state terpisah) supaya
 * tidak ada render dengan nilai lama yang membuat kursor melompat saat
 * mengetik cepat.
 */
export const RupiahInput = ({ value, onValueChange, label, className, placeholder, ...props }: RupiahInputProps) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value.replace(/[^\d]/g, "");
    const numValue = parseInt(rawValue) || 0;
    onValueChange(numValue);
  };

  return (
    <div className="space-y-1.5">
      {label && <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">{label}</label>}
      <Input
        inputMode="numeric"
        {...props}
        className={className}
        value={formatRupiah(value)}
        onChange={handleChange}
        placeholder={placeholder ?? "Rp 0"}
      />
    </div>
  );
};
