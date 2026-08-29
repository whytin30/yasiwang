import { isDue } from "../domain/scheduler.js";

export function summarizeLists(catalog, progressById, now = Date.now()) {
  return catalog.lists.map((list) => {
    const records = list.wordIds.map((id) => progressById[id]);
    const learned = records.filter(Boolean).length;
    return {
      ...list,
      total: list.wordIds.length,
      learned,
      due: records.filter((record) => isDue(record, now)).length,
      completion: list.wordIds.length ? Math.round((learned / list.wordIds.length) * 100) : 0,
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

export function buildWrongRows(catalog, progressById, now = Date.now()) {
  return Object.entries(progressById)
    .filter(([, progress]) => progress.wrong)
    .map(([id, progress]) => ({
      ...catalog.words[id],
      id,
      nextReviewAt: progress.nextReviewAt,
      due: isDue(progress, now),
    }))
    .filter((row) => row.word)
    .sort((a, b) => Number(b.due) - Number(a.due) || a.word.localeCompare(b.word));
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
