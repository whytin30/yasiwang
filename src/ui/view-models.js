import { isDue } from "../domain/scheduler.js";
import { isActiveWord } from "../domain/session-builder.js";

function cumulativeErrorCount(progress) {
  return (progress?.fuzzyCount ?? 0) + (progress?.forgotCount ?? 0);
}

export function summarizeLists(catalog, progressById, wordFlagsById = {}, now = Date.now()) {
  return catalog.lists.map((list) => {
    const scopeIds = list.wordIds.filter((id) => isActiveWord(id, wordFlagsById));
    const records = scopeIds.map((id) => progressById[id]);
    const learned = records.filter(Boolean).length;
    const wrongIds = scopeIds.filter((id) => progressById[id]?.wrong === true);
    return {
      ...list,
      total: scopeIds.length,
      learned,
      due: records.filter((record) => isDue(record, now)).length,
      wrong: wrongIds.length,
      wrongIds,
      errorCount: list.wordIds.reduce((total, id) => total + cumulativeErrorCount(progressById[id]), 0),
      completion: scopeIds.length ? Math.round((learned / scopeIds.length) * 100) : 0,
    };
  });
}

export function studyCardModel(word, revealed) {
  if (!revealed) return { revealed: false };
  return {
    revealed: true,
    word: word.word,
    phonetic: word.phonetic || "",
    definition: word.definition || "原表未提供中文释义",
  };
}

export function buildWrongRows(catalog, progressById, wordFlagsById = {}, now = Date.now()) {
  return Object.entries(progressById)
    .filter(([id, progress]) => progress.wrong && isActiveWord(id, wordFlagsById))
    .map(([id, progress]) => ({
      ...catalog.words[id],
      id,
      nextReviewAt: progress.nextReviewAt,
      due: isDue(progress, now),
      errorCount: cumulativeErrorCount(progress),
    }))
    .filter((row) => row.word)
    .sort((a, b) => Number(b.due) - Number(a.due) || a.word.localeCompare(b.word));
}

function collectionRow(id, word, progress, flags, now) {
  return {
    id,
    word: word.word,
    definition: word.definition || "",
    phonetic: word.phonetic || "",
    starred: flags.starred === true,
    excluded: flags.excluded === true,
    due: isDue(progress, now),
  };
}

export function buildStarredRows(catalog, progressById, wordFlagsById, now = Date.now()) {
  const rows = Object.entries(catalog.words)
    .filter(([id]) => wordFlagsById[id]?.starred === true)
    .map(([id, word]) => collectionRow(id, word, progressById[id], wordFlagsById[id], now));
  return {
    rows,
    practiceIds: rows.filter((row) => !row.excluded).map((row) => row.id),
  };
}

export function buildMasteredRows(catalog, progressById, wordFlagsById, query = "") {
  const needle = String(query).trim().toLocaleLowerCase();
  return Object.entries(catalog.words)
    .filter(([id]) => wordFlagsById[id]?.excluded === true)
    .map(([id, word]) => collectionRow(id, word, progressById[id], wordFlagsById[id], Date.now()))
    .filter((row) => !needle || row.word.toLocaleLowerCase().includes(needle) || row.definition.toLocaleLowerCase().includes(needle));
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function buildStatsModel(catalog, progressById, dailyStats, now = Date.now()) {
  const records = Object.values(progressById);
  const stageCounts = {};
  for (const progress of records) stageCounts[progress.stage] = (stageCounts[progress.stage] ?? 0) + 1;
  const activity = [];
  const current = new Date(now);
  current.setHours(12, 0, 0, 0);
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(current);
    date.setDate(current.getDate() - offset);
    const key = dateKey(date);
    activity.push({ date: key, ratings: dailyStats[key]?.ratings ?? 0 });
  }
  return {
    total: Object.keys(catalog.words).length,
    learned: records.length,
    wrong: records.filter((progress) => progress.wrong).length,
    stageCounts,
    activity,
  };
}
