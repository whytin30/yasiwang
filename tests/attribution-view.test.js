import { describe, expect, it } from "vitest";
import { renderAttributions } from "../src/ui/attribution-view.js";
describe("attribution view", () => {
  it("escapes metadata, filters by word or author, and keeps only https links", () => {
    const container = { innerHTML: "", querySelector: () => ({ addEventListener() {}, value: "" }) };
    renderAttributions(container, { entries: { hotel: { word: "hotel", author: "<Alice>", sourcePageUrl: "javascript:bad", licenseName: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" } }, query: "alice" }, { back() {}, search() {} });
    expect(container.innerHTML).toContain("&lt;Alice&gt;"); expect(container.innerHTML).not.toContain('href="javascript:bad"'); expect(container.innerHTML).toContain("creativecommons.org");
  });
});
