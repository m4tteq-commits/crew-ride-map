export interface QueuedMessage {
  id: string;
  roomId: string;
  userId: string;
  nickname: string;
  body: string;
  messageType: "text" | "voice";
  createdAt: string;
  audioBlob?: Blob;
  audioDurationS?: number;
}

const DB_NAME = "drive-together-outbox";
const STORE_NAME = "messages";
const MAX_QUEUED_MESSAGES = 30;
const MAX_QUEUED_BYTES = 20 * 1024 * 1024;

function openOutbox(): Promise<IDBDatabase> {
  if (!("indexedDB" in globalThis)) return Promise.reject(new Error("Offline message storage is unavailable"));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      store.createIndex("room-user", ["roomId", "userId"]);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open offline message storage"));
  });
}

function withStore<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openOutbox().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    const request = operation(transaction.objectStore(STORE_NAME));
    let result!: T;
    request.onsuccess = () => { result = request.result; };
    request.onerror = () => reject(request.error ?? new Error("Offline message storage operation failed"));
    transaction.oncomplete = () => { db.close(); resolve(result); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("Offline message storage transaction failed")); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("Offline message storage transaction aborted")); };
  }));
}

export async function listQueuedMessages(roomId: string, userId: string): Promise<QueuedMessage[]> {
  const db = await openOutbox();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).index("room-user").getAll(IDBKeyRange.only([roomId, userId]));
    request.onsuccess = () => resolve(request.result as QueuedMessage[]);
    request.onerror = () => reject(request.error ?? new Error("Could not read offline messages"));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not read offline messages"));
  });
}

export async function storeQueuedMessage(message: QueuedMessage): Promise<void> {
  const existing = (await listQueuedMessages(message.roomId, message.userId)).filter(item => item.id !== message.id);
  if (existing.length >= MAX_QUEUED_MESSAGES) throw new Error("Offline message queue is full");
  const queuedBytes = existing.reduce((total, item) => total + (item.audioBlob?.size ?? 0), 0);
  if (queuedBytes + (message.audioBlob?.size ?? 0) > MAX_QUEUED_BYTES) throw new Error("Offline message storage limit reached");
  await withStore("readwrite", store => store.put(message));
}

export async function deleteQueuedMessage(id: string): Promise<void> {
  await withStore("readwrite", store => store.delete(id));
}

export function isTransientSendError(error: unknown): boolean {
  if (error instanceof TypeError) return /fetch|network|connection|timeout/i.test(error.message);
  if (!error || typeof error !== "object") return false;
  const candidate = error as { status?: number | string; statusCode?: number | string; message?: string };
  const status = Number(candidate.status ?? candidate.statusCode);
  if (status === 0 || status >= 500) return true;
  return /network|fetch|connection|timeout/i.test(candidate.message ?? "");
}
