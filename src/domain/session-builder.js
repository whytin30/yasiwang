import { isDue } from "./scheduler.js";

export function isActiveWord(wordId, wordFlagsById = {}) {
  return wordFlagsById[wordId]?.excluded !== true;
}

function shuffled(values, rng) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(rng() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function buildSession({ catalog, progressById, wordFlagsById = {}, listId, newCount = 0, now = Date.now(), rng = Math.random }) {
  const list = listId === null ? null : catalog.lists.find((item) => item.id === listId);
  if (listId !== null && !list) throw new Error(`Unknown list: ${listId}`);
  const scopeIds = (list ? list.wordIds : Object.keys(catalog.words))
    .filter((wordId) => isActiveWord(wordId, wordFlagsById));
  const dueIds = scopeIds.filter((wordId) => isDue(progressById[wordId], now));
  const dueWrong = dueIds.filter((wordId) => progressById[wordId].wrong);
  const dueOther = dueIds.filter((wordId) => !progressById[wordId].wrong);
  if (!list) return [...dueWrong, ...dueOther];

  const requested = Math.max(0, Math.trunc(Number(newCount) || 0));
  const newIds = shuffled(scopeIds.filter((wordId) => !progressById[wordId]), rng).slice(0, requested);
  return [...dueWrong, ...dueOther, ...newIds];
}
