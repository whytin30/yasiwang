import { describe, expect, it } from "vitest";
import { renderWordCollection } from "../src/ui/word-collection-view.js";

function fakeContainer() {
  const nodes = new Map();
  const getNode = (selector) => {
    if (!nodes.has(selector)) {
      const handlers = {};
      nodes.set(selector, {
        addEventListener(event, handler) { handlers[event] = handler; },
        click() { handlers.click?.({ currentTarget: this }); },
      });
    }
    return nodes.get(selector);
  };
  return {
    innerHTML: "",
    querySelector(selector) { return getNode(selector); },
    querySelectorAll() { return []; },
    click(selector) { getNode(selector).click(); },
  };
}

describe("word collection view", () => {
  it("shows active and mastered starred words while practicing only eligible IDs", () => {
    const container = fakeContainer();
    const practiced = [];
    renderWordCollection(container, {
      mode: "starred",
      rows: [
        { id: "hotel", word: "hotel", definition: "\u9152\u5e97", starred: true, excluded: false },
        { id: "museum", word: "museum", definition: "\u535a\u7269\u9986", starred: true, excluded: true },
      ],
      practiceIds: ["hotel"],
      query: "",
    }, { practice(ids) { practiced.push(ids); }, toggleStar() {}, restore() {}, search() {} });

    expect(container.innerHTML).toContain("\u5b66\u4e60\u4e2d");
    expect(container.innerHTML).toContain("\u5df2\u638c\u63e1");

    container.click("[data-practice]");
    expect(practiced).toEqual([["hotel"]]);
  });

  it("offers search, restore, and star toggles for mastered words", () => {
    const container = fakeContainer();
    renderWordCollection(container, {
      mode: "mastered",
      rows: [{ id: "museum", word: "museum", definition: "\u535a\u7269\u9986", starred: true, excluded: true }],
      practiceIds: [],
      query: "muse",
    }, { practice() {}, toggleStar() {}, restore() {}, search() {} });

    expect(container.innerHTML).toContain('type="search"');
    expect(container.innerHTML).toContain('value="muse"');
    expect(container.innerHTML).toContain('data-restore="museum"');
    expect(container.innerHTML).toContain('data-star="museum"');
  });

  it.each([
    ["starred", "\u6682\u65e0\u6536\u85cf\u5355\u8bcd"],
    ["mastered", "\u6682\u65e0\u5df2\u638c\u63e1\u5355\u8bcd"],
  ])("renders a useful empty state for %s collections", (mode, message) => {
    const container = fakeContainer();
    renderWordCollection(container, { mode, rows: [], practiceIds: [], query: "" }, {
      practice() {}, toggleStar() {}, restore() {}, search() {},
    });

    expect(container.innerHTML).toContain(message);
  });
});
