// Notifikasi push browser (Web Push) — 26 Nov 2026.
// Alur: izin browser -> daftarkan service worker (/sw.js) -> berlangganan dengan
// kunci VAPID server -> simpan langganan ke akun yang sedang login.
import api from "@/lib/api";

export type StatusPush = "aktif" | "belum" | "diblokir" | "tidak-didukung" | "server-mati";

export const pushDidukung = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// iPhone/iPad: push hanya tersedia bila web dibuka dari ikon di Layar Utama.
export const perluLayarUtamaIOS = () => {
  if (typeof window === "undefined") return false;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true;
  return ios && !standalone;
};

function keUint8(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

let kunciCache: string | null | undefined;
async function ambilKunci(): Promise<string | null> {
  if (kunciCache !== undefined) return kunciCache;
  try {
    const { data } = await api.get("/push/kunci");
    kunciCache = data?.aktif ? data.kunci : null;
  } catch {
    kunciCache = null;
  }
  return kunciCache ?? null;
}

async function registrasi() {
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  return reg;
}

export async function statusPush(): Promise<StatusPush> {
  if (!pushDidukung()) return "tidak-didukung";
  if (!(await ambilKunci())) return "server-mati";
  if (Notification.permission === "denied") return "diblokir";
  if (Notification.permission !== "granted") return "belum";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "aktif" : "belum";
}

/** Pastikan browser ini berlangganan & tertaut ke akun yang login (tanpa memunculkan popup izin). */
export async function pastikanLangganan(): Promise<boolean> {
  if (!pushDidukung() || Notification.permission !== "granted") return false;
  const kunci = await ambilKunci();
  if (!kunci) return false;
  const reg = await registrasi();
  let sub = await reg.pushManager.getSubscription();
  // Kunci server berganti -> langganan lama tidak berlaku
  if (sub) {
    const lama = sub.options?.applicationServerKey;
    const baru = keUint8(kunci);
    if (lama && !new Uint8Array(lama).every((b, i) => b === baru[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keUint8(kunci) });
  }
  await api.post("/push/langganan", { langganan: sub.toJSON() });
  return true;
}

/** Minta izin browser lalu aktifkan. Harus dipanggil dari klik tombol. */
export async function aktifkanPush(): Promise<StatusPush> {
  if (!pushDidukung()) return "tidak-didukung";
  if (!(await ambilKunci())) return "server-mati";
  const izin = await Notification.requestPermission();
  if (izin === "denied") return "diblokir";
  if (izin !== "granted") return "belum";
  return (await pastikanLangganan()) ? "aktif" : "belum";
}

/** Matikan notifikasi di browser ini. */
export async function matikanPush() {
  if (!pushDidukung()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api.post("/push/berhenti", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
}

/**
 * Saat logout: lepaskan browser ini dari akun (izin browser tetap), agar kabar
 * akun lama tidak muncul lagi. Token dikirim langsung karena sesi segera dihapus.
 */
export async function lepasPerangkatSaatLogout(token?: string) {
  try {
    if (!pushDidukung() || !token) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await api.post("/push/berhenti", { endpoint: sub.endpoint }, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    /* abaikan */
  }
}
