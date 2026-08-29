const FORMAT_VERSION = 1;

export function createBackup(snapshot, catalogMeta, now = Date.now()) {
  return {
    formatVersion: FORMAT_VERSION,
    catalogVersion: catalogMeta.catalogVersion,
    listIds: [...catalogMeta.listIds],
    exportedAt: new Date(now).toISOString(),
    progress: structuredClone(snapshot.progress ?? {}),
    settings: structuredClone(snapshot.settings ?? {}),
    dailyStats: structuredClone(snapshot.dailyStats ?? {}),
    meta: structuredClone(snapshot.meta ?? {}),
  };
}

export function validateBackup(value, catalog) {
  if (!value || typeof value !== "object" || value.formatVersion !== FORMAT_VERSION) {
    throw new Error("Unsupported backup format");
  }
  if (!value.progress || typeof value.progress !== "object" || Array.isArray(value.progress)) {
    throw new Error("Backup progress is missing");
  }
  for (const [wordId, progress] of Object.entries(value.progress)) {
    if (!progress || !Number.isInteger(progress.stage) || progress.stage < 0 || progress.stage > 9) {
      throw new Error(`Invalid stage for ${wordId}`);
    }
    for (const key of ["nextReviewAt", "lastReviewedAt"]) {
      if (progress[key] !== undefined && !Number.isFinite(progress[key])) throw new Error(`Invalid timestamp for ${wordId}`);
    }
  }
  const backupIds = Object.keys(value.progress);
  const catalogIds = Object.keys(catalog.words);
  const matchedWordCount = backupIds.filter((id) => catalog.words[id]).length;
  return {
    data: value,
    matchedWordCount,
    missingWordCount: backupIds.length - matchedWordCount,
    newCatalogWordCount: catalogIds.filter((id) => !value.progress[id]).length,
    catalogVersionMatches: value.catalogVersion === catalog.version,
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
    settings: data.settings ?? {},
    dailyStats: data.dailyStats ?? {},
    meta: data.meta ?? {},
  });
}
