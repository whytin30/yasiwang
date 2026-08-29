import { expect, it } from "vitest";
import catalog from "../src/data/catalog.json";
import report from "../src/data/catalog-report.json";

it("ships all 49 validated lists with resolvable global words", () => {
  expect(catalog.lists).toHaveLength(49);
  expect(report.successfulLists).toBe(49);
  expect(report.failures).toEqual([]);
  for (const list of catalog.lists) {
    expect(list.wordIds.length).toBeGreaterThan(0);
    expect(list.wordIds.every((id) => catalog.words[id])).toBe(true);
  }
});
