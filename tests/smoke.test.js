// @vitest-environment happy-dom

import { describe, expect, it, vi } from "vitest";
import * as main from "../src/main.js";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

function fakeSpeech() {
  return {
    stop() {},
    speak() {},
    loadVoices() {},
    getVoices() { return []; },
    onVoicesChanged() {},
  };
}

function appCatalog() {
  return {
    version: "test-v1",
    lists: [{ id: "list", name: "List", wordIds: ["hotel"] }],
    words: { hotel: { id: "hotel", word: "hotel", definition: "酒店", phonetic: "həʊˈtel" } },
  };
}

function twoListCatalog() {
  return {
    version: "test-v1",
    lists: [
      { id: "first", name: "First", wordIds: ["hotel"] },
      { id: "second", name: "Second", wordIds: ["museum"] },
    ],
    words: {
      hotel: { id: "hotel", word: "hotel", definition: "酒店", phonetic: "həʊˈtel" },
      museum: { id: "museum", word: "museum", definition: "博物馆", phonetic: "mjuˈziːəm" },
    },
  };
}

function startList(root, listId) {
  root.querySelector(`[data-list="${listId}"]`).click();
  root.querySelector("[data-start-list]").click();
}

describe("application shell", () => {
  it("exposes the four bottom navigation destinations and a polite status region", () => {
    expect(Object.keys(main.routes)).toEqual(["library", "wrong", "stats", "settings"]);
    const root = document.createElement("div");

    main.renderShell(root);

    expect(root.querySelectorAll("[data-route]")).toHaveLength(4);
    const notice = root.querySelector("[data-notice]");
    expect(notice?.getAttribute("role")).toBe("status");
    expect(notice?.getAttribute("aria-live")).toBe("polite");
    expect(notice?.hidden).toBe(true);
  });

  it("shows notifications through the live region without a blocking dialog", () => {
    expect(main.createPageNotifier).toBeTypeOf("function");
    const root = document.createElement("div");
    main.renderShell(root);

    main.createPageNotifier(root)("收藏状态未保存，请重试。");

    const notice = root.querySelector("[data-notice]");
    expect(notice.textContent).toBe("收藏状态未保存，请重试。");
    expect(notice.hidden).toBe(false);
  });
});

describe("word flag application wiring", () => {
  it("handles a collection-star rejection without optimistic state or alert", async () => {
    expect(main.bootstrap).toBeTypeOf("function");
    const root = document.createElement("div");
    const alert = vi.fn();
    let attempts = 0;
    const store = {
      async init() {},
      async getAllProgress() { return {}; },
      async getAllWordFlags() {
        return { hotel: { starred: true, excluded: false, excludedAt: null } };
      },
      async getSettings() { return { autoplay: false, speechRate: 0.9, voiceId: "" }; },
      async getDailyStats() { return {}; },
      async setStarred() { attempts += 1; throw new Error("disk full"); },
    };

    await main.bootstrap(root, {
      catalog: appCatalog(),
      store,
      speech: fakeSpeech(),
      dialogs: { alert, confirm: vi.fn() },
    });
    root.querySelector("[data-open-starred]").click();
    const star = root.querySelector("[data-star]");
    star.click();
    expect(star.disabled).toBe(true);

    await Promise.resolve();
    await Promise.resolve();

    expect(attempts).toBe(1);
    expect(star.disabled).toBe(false);
    expect(star.textContent).toContain("取消收藏");
    expect(root.querySelector("[data-notice]").textContent).toBe("收藏状态未保存，请重试。");
    expect(alert).not.toHaveBeenCalled();
  });

  it("handles a study-star rejection through the live card without changing the displayed flag", async () => {
    const root = document.createElement("div");
    const alert = vi.fn();
    const store = {
      async init() {},
      async getAllProgress() { return {}; },
      async getAllWordFlags() { return {}; },
      async getSettings() { return { autoplay: false, speechRate: 0.9, voiceId: "" }; },
      async getDailyStats() { return {}; },
      async setStarred() { throw new Error("disk full"); },
    };

    await main.bootstrap(root, {
      catalog: appCatalog(),
      store,
      speech: fakeSpeech(),
      dialogs: { alert, confirm: vi.fn() },
    });
    startList(root, "list");
    root.querySelector("[data-reveal]").click();
    const star = root.querySelector("[data-star]");
    star.click();
    expect(star.disabled).toBe(true);

    await Promise.resolve();
    await Promise.resolve();

    expect(star.disabled).toBe(false);
    expect(star.getAttribute("aria-pressed")).toBe("false");
    expect(star.textContent).toContain("收藏单词");
    expect(root.querySelector("[data-notice]").textContent).toBe("收藏状态未保存，请重试。");
    expect(alert).not.toHaveBeenCalled();
  });

  it("keeps a new live study session in place when an exited card's delayed rating finishes", async () => {
    const pending = deferred();
    const root = document.createElement("div");
    const alert = vi.fn();
    let ratings = 0;
    const store = {
      async init() {},
      async getAllProgress() { return {}; },
      async getAllWordFlags() { return {}; },
      async getSettings() { return { autoplay: false, speechRate: 0.9, voiceId: "" }; },
      async getDailyStats() { return {}; },
      async rate() { ratings += 1; await pending.promise; return { stage: 1, wrong: false, knownStreak: 1 }; },
    };

    await main.bootstrap(root, {
      catalog: twoListCatalog(),
      store,
      speech: fakeSpeech(),
      dialogs: { alert, confirm: vi.fn() },
    });
    startList(root, "first");
    root.querySelector("[data-reveal]").click();
    root.querySelector('[data-rating="known"]').click();
    expect(root.querySelector("[data-exit]").disabled).toBe(true);

    root.querySelector("[data-exit]").dispatchEvent(new Event("click"));
    root.querySelector("[data-back]").click();
    startList(root, "second");
    expect(root.querySelector(".study-toolbar").textContent).toContain("1 / 1");
    expect(root.querySelector(".word-card").textContent).toContain("点击卡片查看答案");

    pending.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(ratings).toBe(1);
    expect(root.querySelector(".study-toolbar").textContent).toContain("1 / 1");
    expect(root.querySelector(".word-card").textContent).toContain("点击卡片查看答案");
    expect(alert).not.toHaveBeenCalled();
  });
});
