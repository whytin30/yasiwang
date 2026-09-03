import { describe, expect, it } from "vitest";
import * as main from "../src/main.js";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

function studyControls() {
  const controls = [
    { kind: "exit", disabled: false },
    { kind: "star", disabled: false },
    { kind: "rating", disabled: false },
    { kind: "rating", disabled: false },
    { kind: "rating", disabled: false },
    { kind: "exclude", disabled: false },
  ];
  const attributeFor = {
    exit: "[data-exit]",
    star: "[data-star]",
    rating: "[data-rating]",
    exclude: "[data-exclude]",
  };
  return {
    controls,
    container: {
      querySelectorAll(selector) {
        return controls.filter((control) => selector.includes(attributeFor[control.kind]));
      },
    },
  };
}

describe("flag mutation controller", () => {
  it.each([
    ["star", "收藏状态未保存，请重试。", (controller, control) => controller.star("hotel", true, control)],
    ["exclude", "已掌握状态未保存，请重试。", (controller, control) => controller.exclude("hotel", control)],
    ["restore", "恢复学习状态未保存，请重试。", (controller, control) => controller.restore("hotel", control)],
  ])("handles a rejected %s save once without applying optimistic state", async (_name, message, run) => {
    expect(main.createFlagMutationController).toBeTypeOf("function");
    const notifications = [];
    const state = {};
    const control = { disabled: false };
    const controller = main.createFlagMutationController({
      persistence: {
        async setStarred() { throw new Error("write failed"); },
        async setExcluded() { throw new Error("write failed"); },
      },
      applySavedFlags(wordId, flags) { state[wordId] = flags; },
      notify(messageText) { notifications.push(messageText); },
    });

    const resultPromise = run(controller, control);
    expect(control.disabled).toBe(true);
    await expect(resultPromise).resolves.toMatchObject({ ok: false, error: new Error("write failed") });

    expect(state).toEqual({});
    expect(notifications).toEqual([message]);
    expect(control.disabled).toBe(false);
  });

  it("applies only the complete flags returned by successful persistence", async () => {
    const pending = deferred();
    const state = {};
    const control = { disabled: false };
    const savedFlags = { starred: true, excluded: true, excludedAt: 1234 };
    const controller = main.createFlagMutationController({
      persistence: {
        async setStarred() { await pending.promise; return savedFlags; },
        async setExcluded() { throw new Error("unused"); },
      },
      applySavedFlags(wordId, flags) { state[wordId] = flags; },
      notify() {},
    });

    const resultPromise = controller.star("hotel", true, control);
    expect(state).toEqual({});
    expect(control.disabled).toBe(true);
    pending.resolve();

    await expect(resultPromise).resolves.toEqual({ ok: true, flags: savedFlags });
    expect(state).toEqual({ hotel: savedFlags });
  });
});

describe("study mutation controller", () => {
  it("does not advance or rerender a new session when an old rating resolves after exit", async () => {
    const pending = deferred();
    const oldCard = {};
    const newCard = {};
    let currentCard = oldCard;
    let rated = 0;
    const advances = [];
    const { controls, container } = studyControls();
    const controller = main.createStudyTerminalController({
      container,
      getCurrentToken: () => currentCard,
      async rateWord() { rated += 1; await pending.promise; },
      flagMutations: { async star() { return { ok: true }; }, async exclude() { return { ok: true }; } },
      async advanceStudy(token) { advances.push(token); },
      rerenderStudy() { throw new Error("must not rerender a new session"); },
      notify() {},
    });

    const oldWrite = controller.rate(oldCard, "hotel", "known");
    currentCard = newCard;
    controller.afterRender(newCard);
    pending.resolve();

    await expect(oldWrite).resolves.toBe(true);
    expect(rated).toBe(1);
    expect(advances).toEqual([]);
    expect(controls.every(({ disabled }) => !disabled)).toBe(true);
  });

  it("serializes star with a terminal action and disables exit, star, rating, and exclusion", async () => {
    const pending = deferred();
    const cardToken = {};
    let rated = 0;
    let starred = 0;
    const { controls, container } = studyControls();
    const controller = main.createStudyTerminalController({
      container,
      getCurrentToken: () => cardToken,
      async rateWord() { rated += 1; await pending.promise; },
      flagMutations: {
        async star() { starred += 1; return { ok: true }; },
        async exclude() { return { ok: true }; },
      },
      async advanceStudy() {},
      rerenderStudy() {},
      notify() {},
    });

    const rating = controller.rate(cardToken, "hotel", "known");
    expect(controls.every(({ disabled }) => disabled)).toBe(true);
    await expect(controller.star(cardToken, "hotel", true, controls[1])).resolves.toBe(false);
    expect({ rated, starred }).toEqual({ rated: 1, starred: 0 });

    pending.resolve();
    await expect(rating).resolves.toBe(true);
    expect({ rated, starred }).toEqual({ rated: 1, starred: 0 });
  });

  it("keeps a persisted rating locked when advancement bookkeeping fails", async () => {
    const bookkeeping = deferred();
    const cardToken = {};
    let rated = 0;
    const notifications = [];
    const { controls, container } = studyControls();
    const controller = main.createStudyTerminalController({
      container,
      getCurrentToken: () => cardToken,
      async rateWord() { rated += 1; },
      flagMutations: { async star() { return { ok: true }; }, async exclude() { return { ok: true }; } },
      async advanceStudy() { await bookkeeping.promise; },
      rerenderStudy() {},
      notify(message) { notifications.push(message); },
    });

    const rating = controller.rate(cardToken, "hotel", "known");
    await Promise.resolve();
    await expect(controller.rate(cardToken, "hotel", "known")).resolves.toBe(false);
    bookkeeping.reject(new Error("meta failed"));
    await expect(rating).resolves.toBe(true);
    await expect(controller.rate(cardToken, "hotel", "known")).resolves.toBe(false);

    expect(rated).toBe(1);
    expect(controls.every(({ disabled }) => disabled)).toBe(true);
    expect(notifications).toEqual(["学习结果已保存，但页面更新失败，请退出学习后重试。"]);
  });

  it("handles a rating persistence failure once and recovers all terminal controls", async () => {
    const cardToken = {};
    const notifications = [];
    let attempts = 0;
    const { controls, container } = studyControls();
    const controller = main.createStudyTerminalController({
      container,
      getCurrentToken: () => cardToken,
      async rateWord() { attempts += 1; throw new Error("write failed"); },
      flagMutations: { async star() { return { ok: true }; }, async exclude() { return { ok: true }; } },
      async advanceStudy() {},
      rerenderStudy() {},
      notify(message) { notifications.push(message); },
    });

    await expect(controller.rate(cardToken, "hotel", "known")).resolves.toBe(false);

    expect(attempts).toBe(1);
    expect(controls.every(({ disabled }) => !disabled)).toBe(true);
    expect(notifications).toEqual(["学习评分未保存，请重试。"]);
  });

  it("advances only once while exclusion overlaps rating", async () => {
    const pending = deferred();
    const cardToken = {};
    let excluded = 0;
    let rated = 0;
    let advanced = 0;
    const { container } = studyControls();
    const controller = main.createStudyTerminalController({
      container,
      getCurrentToken: () => cardToken,
      async rateWord() { rated += 1; },
      flagMutations: {
        async star() { return { ok: true }; },
        async exclude() { excluded += 1; await pending.promise; return { ok: true }; },
      },
      async advanceStudy() { advanced += 1; },
      rerenderStudy() {},
      notify() {},
    });

    const exclusion = controller.exclude(cardToken, "hotel", { disabled: false });
    const rating = controller.rate(cardToken, "hotel", "known");
    pending.resolve();

    await expect(Promise.all([exclusion, rating])).resolves.toEqual([true, false]);
    expect({ excluded, rated, advanced }).toEqual({ excluded: 1, rated: 0, advanced: 1 });
  });
});
