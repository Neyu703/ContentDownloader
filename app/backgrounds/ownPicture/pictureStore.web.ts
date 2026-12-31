const DATABASE = "contentdownloader";
const STORE = "pictures";

/** Runs one request against the picture store; localStorage is too small for photos. */
async function run<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const running = request(database.transaction(STORE, mode).objectStore(STORE));
      running.onsuccess = () => resolve(running.result);
      running.onerror = () => reject(running.error);
    });
  } finally {
    database.close();
  }
}

/** Web: keeps the picked picture in the browser. Returns its name. */
export async function storePicture(uri: string): Promise<string> {
  const name = `background-${Date.now()}`;
  const picture = await (await fetch(uri)).blob();
  await run("readwrite", (store) => store.put(picture, name));
  return name;
}

const addresses = new Map<string, string>();

/** The address to show, or null if the picture is gone. */
export async function loadPicture(name: string): Promise<string | null> {
  const known = addresses.get(name);
  if (known) return known;
  const picture = await run<unknown>("readonly", (store) => store.get(name));
  if (!(picture instanceof Blob)) return null;
  const address = URL.createObjectURL(picture);
  addresses.set(name, address);
  return address;
}

export async function deletePicture(name: string): Promise<void> {
  const address = addresses.get(name);
  if (address) URL.revokeObjectURL(address);
  addresses.delete(name);
  await run("readwrite", (store) => store.delete(name));
}
