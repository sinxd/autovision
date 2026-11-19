import { useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

declare global {
  interface Window {
    google?: any;
  }
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

/**
 * Tombol "Sign in with Google" berbasis Google Identity Services.
 * Fail-safe: kalau VITE_GOOGLE_CLIENT_ID belum diatur, komponen tidak
 * menampilkan apa-apa (halaman login tetap berfungsi normal).
 */
export default function GoogleLoginButton() {
  const { loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const btnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return; // belum dikonfigurasi -> jangan tampilkan

    const handleCredential = async (response: any) => {
      try {
        await loginWithGoogle(response.credential);
        toast.success("Berhasil masuk dengan Google!");
        // redirect ditangani oleh efek useAuth di halaman login
      } catch (error: any) {
        toast.error(typeof error === "string" ? error : "Login Google gagal.");
      }
    };

    const init = () => {
      if (!window.google || !btnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredential,
      });
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: "outline",
        size: "large",
        width: 320,
        text: "signin_with",
        shape: "pill",
      });
    };

    // Muat script Google Identity Services sekali saja
    if (window.google) {
      init();
    } else {
      const existing = document.getElementById("google-identity-script");
      if (existing) {
        existing.addEventListener("load", init);
      } else {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.id = "google-identity-script";
        script.onload = init;
        document.body.appendChild(script);
      }
    }
  }, [loginWithGoogle, navigate]);

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <div className="w-full flex flex-col items-center gap-3">
      <div className="flex items-center gap-3 w-full">
        <div className="h-px bg-slate-200 flex-1" />
        <span className="text-xs text-slate-400 font-medium">atau</span>
        <div className="h-px bg-slate-200 flex-1" />
      </div>
      <div ref={btnRef} className="flex justify-center" />
    </div>
  );
}
