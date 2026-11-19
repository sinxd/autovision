import { Check, X } from "lucide-react";
import { SYARAT_PASSWORD } from "@/lib/password";

// Daftar syarat password yang berubah hijau saat terpenuhi (form daftar, reset, dan ganti password).
export default function SyaratPassword({ password }: { password: string }) {
  return (
    <ul className="grid grid-cols-1 gap-x-4 gap-y-1 pt-1 sm:grid-cols-2" aria-label="Syarat password">
      {SYARAT_PASSWORD.map((s) => {
        const ok = s.cek(password || "");
        return (
          <li key={s.label} className={`flex items-center gap-1.5 text-xs ${ok ? "text-emerald-600" : "text-slate-500"}`}>
            {ok ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" className="text-slate-400" />}
            <span>{s.label}</span>
            <span className="sr-only">{ok ? "(terpenuhi)" : "(belum terpenuhi)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
