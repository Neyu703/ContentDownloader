import { deletePicture, loadPicture, storePicture } from "../../backgrounds/ownPicture/pictureStore.web";

/** As much of IndexedDB as the store uses. */
function fakeIndexedDb(failure?: "open" | "request") {
  const pictures = new Map<string, unknown>();
  const answer = (result: unknown, isFailing: boolean) => {
    const request = { result, error: new Error("blocked") } as unknown as IDBOpenDBRequest;
    queueMicrotask(() => {
      if (isFailing) return request.onerror!({} as Event);
      request.onupgradeneeded?.({} as IDBVersionChangeEvent);
      request.onsuccess!({} as Event);
    });
    return request;
  };
  const store = {
    put: (value: unknown, name: string) => answer(void pictures.set(name, value), failure === "request"),
    get: (name: string) => answer(pictures.get(name), failure === "request"),
    delete: (name: string) => answer(void pictures.delete(name), failure === "request"),
  };
  const database = { createObjectStore: jest.fn(), transaction: () => ({ objectStore: () => store }), close: jest.fn() };
  global.indexedDB = { open: () => answer(database, failure === "open") } as never;
  return database;
}

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ blob: async () => new Blob(["x"]) }) as never;
  URL.createObjectURL = jest.fn(() => "blob:1");
  URL.revokeObjectURL = jest.fn();
});

it("stores, loads once and deletes a picture", async () => {
  const database = fakeIndexedDb();
  const name = await storePicture("blob:picked");
  expect(await loadPicture(name)).toBe("blob:1");
  expect(await loadPicture(name)).toBe("blob:1");
  expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  await deletePicture(name);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:1");
  expect(await loadPicture(name)).toBeNull();
  await deletePicture(name);
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  expect(database.close).toHaveBeenCalled();
});

it.each(["open", "request"] as const)("passes on a failed %s", async (failure) => {
  fakeIndexedDb(failure);
  await expect(loadPicture("other")).rejects.toThrow("blocked");
});
