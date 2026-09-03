const TERMINAL_CONTROLS = "[data-exit], [data-star], [data-rating], [data-exclude]";
const STUDY_MUTATION_CONTROLS = "[data-star], [data-rating], [data-exclude]";

export function createStudyTerminalController({
  container,
  getCurrentToken,
  rateWord,
  flagMutations,
  advanceStudy,
  rerenderStudy,
  notify,
}) {
  let inFlight = null;
  const committedCards = new WeakSet();

  function setControlsDisabled(selector, disabled) {
    container.querySelectorAll(selector).forEach((control) => {
      control.disabled = disabled;
    });
  }

  function syncControls() {
    setControlsDisabled(TERMINAL_CONTROLS, false);
    const currentToken = getCurrentToken();
    if (currentToken && committedCards.has(currentToken)) {
      setControlsDisabled(TERMINAL_CONTROLS, true);
    }
    if (inFlight) {
      setControlsDisabled(inFlight.terminal ? TERMINAL_CONTROLS : STUDY_MUTATION_CONTROLS, true);
    }
  }

  function begin(token, terminal) {
    if (!token || token !== getCurrentToken() || inFlight || committedCards.has(token)) return null;
    const operation = { token, terminal };
    inFlight = operation;
    syncControls();
    return operation;
  }

  function finish(operation) {
    if (inFlight === operation) inFlight = null;
    syncControls();
  }

  async function runTerminal(token, persist, persistenceFailureMessage) {
    const operation = begin(token, true);
    if (!operation) return false;

    try {
      const result = await persist();
      if (result?.ok === false) {
        finish(operation);
        return false;
      }
    } catch {
      notify(persistenceFailureMessage);
      finish(operation);
      return false;
    }

    committedCards.add(token);
    if (token === getCurrentToken()) {
      try {
        await advanceStudy(token);
      } catch {
        notify("学习结果已保存，但页面更新失败，请退出学习后重试。");
      }
    }
    finish(operation);
    return true;
  }

  return {
    async star(token, wordId, starred, control) {
      const operation = begin(token, false);
      if (!operation) return false;

      let result;
      try {
        result = await flagMutations.star(wordId, starred, control);
      } catch {
        notify("收藏状态未保存，请重试。");
        result = { ok: false };
      }

      if (inFlight === operation) inFlight = null;
      if (result.ok && token === getCurrentToken()) {
        try {
          rerenderStudy(token);
        } catch {
          notify("收藏状态已保存，但页面更新失败，请重新进入学习。");
        }
      }
      syncControls();
      return result.ok;
    },
    rate(token, wordId, rating) {
      return runTerminal(
        token,
        () => rateWord(wordId, rating),
        "学习评分未保存，请重试。",
      );
    },
    exclude(token, wordId, control) {
      return runTerminal(
        token,
        () => flagMutations.exclude(wordId, control),
        "已掌握状态未保存，请重试。",
      );
    },
    afterRender(token) {
      if (token === getCurrentToken()) syncControls();
    },
  };
}
