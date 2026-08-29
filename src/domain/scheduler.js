export const INTERVALS = Object.freeze([
  5 * 60_000,
  30 * 60_000,
  12 * 60 * 60_000,
  24 * 60 * 60_000,
  2 * 24 * 60 * 60_000,
  4 * 24 * 60 * 60_000,
  7 * 24 * 60 * 60_000,
  15 * 24 * 60 * 60_000,
  30 * 24 * 60 * 60_000,
  60 * 24 * 60 * 60_000,
]);

export function isDue(progress, now = Date.now()) {
  return Boolean(progress && progress.stage >= 0 && Number(progress.nextReviewAt) <= now);
}

export function rateProgress(progress, rating, now = Date.now()) {
  if (!Number.isFinite(now)) throw new TypeError("now must be a finite timestamp");
  if (!["known", "fuzzy", "forgot"].includes(rating)) throw new Error(`Unknown rating: ${rating}`);
  const current = {
    stage: -1,
    wrong: false,
    knownStreak: 0,
    knownCount: 0,
    fuzzyCount: 0,
    forgotCount: 0,
    ...progress,
  };

  let stage;
  let wrong = current.wrong;
  let knownStreak = current.knownStreak;
  if (rating === "known") {
    stage = Math.min(9, current.stage + 1);
    if (wrong) {
      knownStreak += 1;
      if (knownStreak >= 3) {
        wrong = false;
        knownStreak = 0;
      }
    } else {
      knownStreak = 0;
    }
  } else if (rating === "fuzzy") {
    stage = Math.max(0, current.stage - 1);
    wrong = true;
    knownStreak = 0;
  } else {
    stage = 0;
    wrong = true;
    knownStreak = 0;
  }

  return {
    ...current,
    stage,
    wrong,
    knownStreak,
    knownCount: current.knownCount + (rating === "known" ? 1 : 0),
    fuzzyCount: current.fuzzyCount + (rating === "fuzzy" ? 1 : 0),
    forgotCount: current.forgotCount + (rating === "forgot" ? 1 : 0),
    lastReviewedAt: now,
    nextReviewAt: now + INTERVALS[stage],
  };
}
