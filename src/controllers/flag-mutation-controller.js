const FAILURE_MESSAGES = Object.freeze({
  star: "收藏状态未保存，请重试。",
  exclude: "已掌握状态未保存，请重试。",
  restore: "恢复学习状态未保存，请重试。",
});

export function createFlagMutationController({ persistence, applySavedFlags, notify }) {
  async function run(wordId, control, save, failureMessage) {
    if (control) control.disabled = true;
    try {
      const flags = await save();
      applySavedFlags(wordId, flags);
      return { ok: true, flags };
    } catch (error) {
      if (control) control.disabled = false;
      notify(failureMessage);
      return { ok: false, error };
    }
  }

  return {
    star(wordId, starred, control) {
      return run(
        wordId,
        control,
        () => persistence.setStarred(wordId, starred),
        FAILURE_MESSAGES.star,
      );
    },
    exclude(wordId, control) {
      return run(
        wordId,
        control,
        () => persistence.setExcluded(wordId, true),
        FAILURE_MESSAGES.exclude,
      );
    },
    restore(wordId, control) {
      return run(
        wordId,
        control,
        () => persistence.setExcluded(wordId, false),
        FAILURE_MESSAGES.restore,
      );
    },
  };
}
