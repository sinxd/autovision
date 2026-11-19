import CustomerLayout from "@/components/layout/CustomerLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { FileText } from "lucide-react";
import { TERMS_INTRO, TERMS_SECTIONS } from "@/data/termsContent";

const SECTIONS = TERMS_SECTIONS;

export default function CustomerTerms() {
  return (
    <CustomerLayout>
      <PageHeader
        title="Syarat & Ketentuan"
        subtitle="Ketentuan penggunaan layanan inspeksi AutoVision."
        icon={FileText}
      />

      <div className="bg-white rounded-3xl border border-slate-100 p-6 sm:p-10 max-w-3xl">
        <p className="text-sm text-slate-500 mb-8">
          {TERMS_INTRO}
        </p>

        <div className="space-y-8">
          {SECTIONS.map((sec) => (
            <section key={sec.title}>
              <h3 className="text-base font-black text-slate-900 mb-3">{sec.title}</h3>
              <ul className="space-y-2">
                {sec.items.map((it, i) => (
                  <li key={i} className="flex gap-3 text-sm text-slate-600 leading-relaxed">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="mt-10 pt-6 border-t border-slate-100">
          <p className="text-xs text-slate-400">
            Ketentuan dapat diperbarui sewaktu-waktu. Perubahan akan berlaku sejak dipublikasikan
            pada aplikasi AutoVision.
          </p>
        </div>
      </div>
    </CustomerLayout>
  );
}
