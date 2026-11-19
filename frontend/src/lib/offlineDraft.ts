// Fitur 4 - Offline Inspection Draft Mode
// Penyimpanan draf inspeksi di IndexedDB (dipilih daripada LocalStorage karena
// data form besar/terstruktur, akses async, dan kapasitas jauh lebih besar).
//
// Tiap draf disimpan per-inspectionId:
//   { id, payload, updatedAt, status: 'pending' | 'synced' }
// 'pending' = belum dipastikan tersimpan di server (mis. saat offline).

const DB_NAME = "autovision_offline";
const STORE = "inspection_drafts";
const VERSION = 1;

export interface InspectionDraft {
  id: string;
  payload: any;
  updatedAt: number;
  status: "pending" | "synced";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        const r = fn(store);
        r.onsuccess = () => resolve(r.result as T);
        r.onerror = () => reject(r.error);
      })
  );
}

// Simpan / perbarui draf (default status 'pending').
export async function saveDraft(id: string, payload: any, status: "pending" | "synced" = "pending"): Promise<void> {
  try {
    const draft: InspectionDraft = { id: String(id), payload, updatedAt: Date.now(), status };
    await tx("readwrite", (s) => s.put(draft));
  } catch (e) {
    // Fail-safe: bila IndexedDB tidak tersedia, jangan ganggu alur utama.
    console.error("[offlineDraft] saveDraft gagal:", e);
  }
}

export async function getDraft(id: string): Promise<InspectionDraft | null> {
  try {
    const r = await tx<InspectionDraft | undefined>("readonly", (s) => s.get(String(id)));
    return r || null;
  } catch {
    return null;
  }
}

export async function markSynced(id: string): Promise<void> {
  try {
    const d = await getDraft(id);
    if (d) await tx("readwrite", (s) => s.put({ ...d, status: "synced" }));
  } catch (e) {
    console.error("[offlineDraft] markSynced gagal:", e);
  }
}

export async function getPendingDrafts(): Promise<InspectionDraft[]> {
  try {
    const all = await tx<InspectionDraft[]>("readonly", (s) => s.getAll());
    return (all || []).filter((d) => d.status === "pending");
  } catch {
    return [];
  }
}

export async function deleteDraft(id: string): Promise<void> {
  try {
    await tx("readwrite", (s) => s.delete(String(id)));
  } catch (e) {
    console.error("[offlineDraft] deleteDraft gagal:", e);
  }
}
