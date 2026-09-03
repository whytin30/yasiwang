import { openDB } from "idb";
export function createAudioCacheStore({ dbName = "vocabulary-audio-cache-meta" } = {}) {
  let db; const getDb = () => db ??= openDB(dbName, 1, { upgrade(database) { if (!database.objectStoreNames.contains("entries")) database.createObjectStore("entries", { keyPath: "url" }); } });
  return { async replace(entries) { const database = await getDb(); const tx = database.transaction("entries", "readwrite"); await tx.store.clear(); await Promise.all(entries.map((entry) => tx.store.put(entry))); await tx.done; }, async getAll() { return (await getDb()).getAll("entries"); }, async clear() { await (await getDb()).clear("entries"); } };
}
