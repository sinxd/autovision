// ─────────────────────────────────────────────────────────────────────────────
// Koneksi Socket.IO untuk percakapan waktu nyata.
//
// Satu koneksi dipakai bersama oleh seluruh halaman. Token login dikirim saat
// handshake; server menaruh koneksi ini di kanal milik pengguna yang login dan
// mengirim event "chat:message" setiap ada pesan baru untuk/dari pengguna ini.
// Bila koneksi terputus, halaman chat tetap memakai polling sebagai cadangan.
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useRef, useState, type RefObject } from "react";
import { io, type Socket } from "socket.io-client";

export type ChatMessage = {
  id: number;
  sender_id: number;
  receiver_id: number;
  message: string;
  booking_id: number | null;
  is_read: number;
  created_at: string;
};

const apiURL: string = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const SERVER_URL = apiURL.replace(/\/api\/?$/, "");

let socket: Socket | null = null;
let tokenAktif: string | null = null;

function ambilToken(): string | null {
  try {
    const raw = localStorage.getItem("car_inspector_user");
    return raw ? JSON.parse(raw)?.token ?? null : null;
  } catch {
    return null;
  }
}

// Mengembalikan koneksi untuk pengguna yang sedang login. Bila token berubah
// (logout lalu login akun lain), koneksi lama ditutup dan dibuat ulang.
export function getSocket(): Socket | null {
  const token = ambilToken();
  if (!token) {
    disconnectSocket();
    return null;
  }
  if (socket && tokenAktif === token) return socket;
  disconnectSocket();
  tokenAktif = token;
  socket = io(SERVER_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnectionDelay: 2000,
  });
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }
  socket = null;
  tokenAktif = null;
}

// Hook: panggil `onMessage` setiap ada pesan chat baru yang melibatkan pengguna
// ini. Mengembalikan status koneksi agar halaman bisa memperlambat polling.
export function useChatRealtime(onMessage: (msg: ChatMessage) => void): boolean {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onChat = (msg: ChatMessage) => handlerRef.current(msg);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("connect_error", onDisconnect);
    s.on("chat:message", onChat);
    setConnected(s.connected);
    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("connect_error", onDisconnect);
      s.off("chat:message", onChat);
    };
  }, []);

  return connected;
}

// Menggulir daftar pesan ke pesan terbaru. Yang digulir hanya area pesan
// (viewport ScrollArea); scrollIntoView() ikut menggeser kotak chat dan halaman
// sehingga daftar kontak dan kepala chat terpotong.
export function gulirKePesanTerakhir(penanda: HTMLElement | null, halus = true) {
  const vp = penanda?.closest('[data-slot="scroll-area-viewport"]') as HTMLElement | null;
  if (vp) vp.scrollTo({ top: vp.scrollHeight, behavior: halus ? "smooth" : "auto" });
}

// Saat keyboard HP terbuka, area chat mengecil sehingga pesan terakhir bisa tertutup.
// Selama kolom ketik di kartu chat yang sama sedang difokus, setiap kali layar
// berubah ukuran daftar pesan digulir lagi ke pesan terbaru.
export function useGulirSaatKeyboard(penanda: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const ubah = () => {
      const el = penanda.current;
      const aktif = document.activeElement as HTMLElement | null;
      if (!el || !aktif || aktif.tagName !== "INPUT") return;
      const kartu = el.closest('[data-slot="card"]');
      if (kartu && kartu.contains(aktif)) gulirKePesanTerakhir(el, false);
    };
    window.addEventListener("resize", ubah);
    window.visualViewport?.addEventListener("resize", ubah);
    return () => {
      window.removeEventListener("resize", ubah);
      window.visualViewport?.removeEventListener("resize", ubah);
    };
  }, [penanda]);
}
