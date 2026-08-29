import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import XLSX from "xlsx";
import { extractWorkbookRows, mergeRows, naturalListCompare, normalizeWord } from "../scripts/build-word-catalog.mjs";

const temporaryDirectories = [];
afterEach(() => temporaryDirectories.splice(0).forEach((directory) => fs.rmSync(directory, { recursive: true, force: true })));

describe("catalog builder", () => {
  it("sorts list names by numeric segments", () => {
    expect(["11.1", "3.3-10", "3.3-2", "3.2"].sort(naturalListCompare))
      .toEqual(["3.2", "3.3-2", "3.3-10", "11.1"]);
  });

  it("normalizes case, width, and surrounding whitespace", () => {
    expect(normalizeWord("  Ｈｏｔｅｌ  ")).toBe("hotel");
  });

  it("merges duplicate words and definitions across lists", () => {
    const catalog = mergeRows([
      { listId: "3.2", order: 1, word: "Hotel", phonetic: "həʊˈtel", definition: "酒店" },
      { listId: "3.3-5", order: 7, word: "hotel", phonetic: "həʊˈtel", definition: "旅馆" },
    ]);
    expect(Object.values(catalog.words)[0]).toMatchObject({
      word: "Hotel",
      phonetic: "həʊˈtel",
      definition: "酒店；旅馆",
      listIds: ["3.2", "3.3-5"],
    });
    expect(catalog.lists.map((list) => list.id)).toEqual(["3.2", "3.3-5"]);
  });

  it("shows a repeated word only once inside the same list", () => {
    const catalog = mergeRows([
      { listId: "3.2", order: 1, word: "tutorial", phonetic: "tjuːˈtɔːrɪəl", definition: "教程" },
      { listId: "3.2", order: 19, word: "Tutorial", phonetic: "tjuːˈtɔːrɪəl", definition: "辅导课" },
    ]);
    expect(catalog.lists[0]).toMatchObject({ sourceCount: 2 });
    expect(catalog.lists[0].wordIds).toHaveLength(1);
    expect(Object.values(catalog.words)[0].definition).toBe("教程；辅导课");
  });

  it("imports number and address lists when phonetic and definition are absent", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "word-catalog-"));
    temporaryDirectories.push(directory);
    const filePath = path.join(directory, "8.3-1.xls");
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ["26", "数字"],
      ["序号", "单词", "音标", "释义"],
      ["1", "62126611", "", ""],
    ]), "Sheet1");
    XLSX.writeFile(workbook, filePath, { bookType: "biff8" });

    expect(extractWorkbookRows(filePath, "8.3-1")).toEqual([
      { listId: "8.3-1", order: 1, word: "62126611", phonetic: "", definition: "" },
    ]);
  });
});
