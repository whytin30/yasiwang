const FORMAT_VERSION = 2;

function nonDefaultWordFlags(wordFlags) {
  return Object.fromEntries(Object.entries(wordFlags ?? {}).filter(([, flags]) => !(
    flags?.starred === false
    && flags?.excluded === false
    && flags?.excludedAt == null
  )));
}

export function createBackup(snapshot, catalogMeta, now = Date.now()) {
  return {
    formatVersion: FORMAT_VERSION,
    catalogVersion: catalogMeta.catalogVersion,
    listIds: [...catalogMeta.listIds],
    exportedAt: new Date(now).toISOString(),
    progress: structuredClone(snapshot.progress ?? {}),
    wordFlags: structuredClone(nonDefaultWordFlags(snapshot.wordFlags)),
    settings: structuredClone(snapshot.settings ?? {}),
    dailyStats: structuredClone(snapshot.dailyStats ?? {}),
    meta: structuredClone(snapshot.meta ?? {}),
  };
}

export function validateBackup(value, catalog) {
  if (!value || typeof value !== "object" || ![1, FORMAT_VERSION].includes(value.formatVersion)) {
    throw new Error("Unsupported backup format");
  }
  const data = structuredClone(value);
  if (data.formatVersion === 1) data.wordFlags = {};
  if (!data.progress || typeof data.progress !== "object" || Array.isArray(data.progress)) {
    throw new Error("Backup progress is missing");
  }
  if (!data.wordFlags || typeof data.wordFlags !== "object" || Array.isArray(data.wordFlags)) {
    throw new Error("Backup word flags are missing");
  }
  for (const [wordId, progress] of Object.entries(data.progress)) {
    if (!progress || !Number.isInteger(progress.stage) || progress.stage < 0 || progress.stage > 9) {
      throw new Error(`Invalid stage for ${wordId}`);
    }
    for (const key of ["nextReviewAt", "lastReviewedAt"]) {
      if (progress[key] !== undefined && !Number.isFinite(progress[key])) throw new Error(`Invalid timestamp for ${wordId}`);
    }
  }
  for (const [wordId, flags] of Object.entries(data.wordFlags)) {
    if (!flags || typeof flags !== "object" || Array.isArray(flags)) throw new Error(`Invalid flags for ${wordId}`);
    for (const key of ["starred", "excluded"]) {
      if (typeof flags[key] !== "boolean") throw new Error(`Invalid ${key} for ${wordId}`);
    }
    if (flags.excludedAt !== null && !Number.isFinite(flags.excludedAt)) {
      throw new Error(`Invalid excludedAt for ${wordId}`);
    }
  }
  const backupIds = [...new Set([...Object.keys(data.progress), ...Object.keys(data.wordFlags)])];
  const catalogIds = Object.keys(catalog.words);
  const isCatalogWord = (id) => Object.hasOwn(catalog.words, id);
  const matchedWordCount = backupIds.filter(isCatalogWord).length;
  data.progress = Object.fromEntries(Object.entries(data.progress).filter(([id]) => isCatalogWord(id)));
  data.wordFlags = Object.fromEntries(Object.entries(data.wordFlags).filter(([id]) => isCatalogWord(id)));
  return {
    data,
    matchedWordCount,
    missingWordCount: backupIds.length - matchedWordCount,
    newCatalogWordCount: catalogIds.filter((id) => !Object.hasOwn(data.progress, id) && !Object.hasOwn(data.wordFlags, id)).length,
    catalogVersionMatches: data.catalogVersion === catalog.version,
  };
}

export async function shareBackup(backup, navigatorObject = globalThis.navigator) {
  const json = `${JSON.stringify(backup, null, 2)}\n`;
  const filename = `vocabulary-backup-${backup.exportedAt.slice(0, 10)}.json`;
  const file = new File([json], filename, { type: "application/json" });
  if (navigatorObject?.share && navigatorObject?.canShare?.({ files: [file] })) {
    await navigatorObject.share({ title: "单词学习进度备份", files: [file] });
    return { shared: true };
  }
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { shared: false };
}

export async function restoreBackup(store, validatedBackup) {
  const data = validatedBackup.data ?? validatedBackup;
  await store.replaceFromBackup({
    progress: data.progress,
    wordFlags: data.wordFlags ?? {},
    settings: data.settings ?? {},
    dailyStats: data.dailyStats ?? {},
    meta: data.meta ?? {},
  });
}
