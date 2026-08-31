import { openDB } from "idb";
import { rateProgress } from "../domain/scheduler.js";

const DEFAULT_SETTINGS = Object.freeze({ autoplay: true, speechRate: 0.9, voiceId: "" });

function localDay(timestamp) {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function keyedObject(db, storeName) {
  const [keys, values] = await Promise.all([db.getAllKeys(storeName), db.getAll(storeName)]);
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}

export function createProgressStore({ dbName = "vocabulary-progress" } = {}) {
  let databasePromise;
  const getDatabase = () => {
    databasePromise ??= openDB(dbName, 1, {
      upgrade(database) {
        for (const name of ["progress", "settings", "dailyStats", "meta"]) {
          if (!database.objectStoreNames.contains(name)) database.createObjectStore(name);
        }
      },
    });
    return databasePromise;
  };

  return {
    async init() {
      await getDatabase();
    },

    async getAllProgress() {
      return keyedObject(await getDatabase(), "progress");
    },

    async rate(wordId, rating, now = Date.now()) {
      const database = await getDatabase();
      const transaction = database.transaction(["progress", "dailyStats"], "readwrite");
      const progressStore = transaction.objectStore("progress");
      const dailyStore = transaction.objectStore("dailyStats");
      const current = await progressStore.get(wordId);
      const next = rateProgress(current, rating, now);
      const dateKey = localDay(now);
      const daily = await dailyStore.get(dateKey) ?? { ratings: 0 };
      await Promise.all([
        progressStore.put(next, wordId),
        dailyStore.put({ ...daily, ratings: daily.ratings + 1 }, dateKey),
      ]);
      await transaction.done;
      return next;
    },

    async removeWrong(wordId) {
      const database = await getDatabase();
      const current = await database.get("progress", wordId);
      if (!current) return false;
      await database.put("progress", { ...current, wrong: false, knownStreak: 0 }, wordId);
      return true;
    },

    async getSettings() {
      const database = await getDatabase();
      return { ...DEFAULT_SETTINGS, ...await database.get("settings", "value") };
    },

    async saveSettings(patch) {
      const database = await getDatabase();
      const next = { ...await this.getSettings(), ...patch };
      await database.put("settings", next, "value");
      return next;
    },

    async getDailyStats() {
      return keyedObject(await getDatabase(), "dailyStats");
    },

    async getMeta() {
      const database = await getDatabase();
      return await database.get("meta", "value") ?? {};
    },

    async saveMeta(patch) {
      const database = await getDatabase();
      const next = { ...await this.getMeta(), ...patch };
      await database.put("meta", next, "value");
      return next;
    },

    async replaceFromBackup({ progress = {}, settings = {}, dailyStats = {}, meta = {} }) {
      const database = await getDatabase();
      const transaction = database.transaction(["progress", "settings", "dailyStats", "meta"], "readwrite");
      await Promise.all([...transaction.objectStoreNames].map((name) => transaction.objectStore(name).clear()));
      await Promise.all(Object.entries(progress).map(([key, value]) => transaction.objectStore("progress").put(value, key)));
      await Promise.all(Object.entries(dailyStats).map(([key, value]) => transaction.objectStore("dailyStats").put(value, key)));
      await transaction.objectStore("settings").put(settings, "value");
      await transaction.objectStore("meta").put(meta, "value");
      await transaction.done;
    },

    async clearAll() {
      const database = await getDatabase();
      const transaction = database.transaction(["progress", "settings", "dailyStats", "meta"], "readwrite");
      await Promise.all([...transaction.objectStoreNames].map((name) => transaction.objectStore(name).clear()));
      await transaction.done;
    },
  };
}
