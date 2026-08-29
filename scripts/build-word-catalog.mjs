import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import XLSX from "xlsx";

const LIST_PATTERN = /^\d+\.\d+(?:-\d+)?\.xls$/i;

export function naturalListCompare(a, b) {
  const parts = (value) => value.split(/[.-]/).map(Number);
  const left = parts(a);
  const right = parts(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? -1) - (right[index] ?? -1);
    if (difference) return difference;
  }
  return 0;
}

export function normalizeWord(text) {
  return String(text ?? "").normalize("NFKC").trim().toLocaleLowerCase("en");
}

function cleanText(text) {
  return String(text ?? "").normalize("NFKC").trim().replace(/\s+/g, " ");
}

function stableWordId(normalizedWord) {
  return `w-${crypto.createHash("sha256").update(normalizedWord, "utf8").digest("hex").slice(0, 16)}`;
}

function mostFrequent(values) {
  const counts = new Map();
  values.filter(Boolean).forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
}

export function mergeRows(rows) {
  const listsById = new Map();
  const aggregates = new Map();

  for (const row of rows) {
    const normalized = normalizeWord(row.word);
    if (!normalized) throw new Error(`List ${row.listId} contains an empty word`);
    const id = stableWordId(normalized);
    if (!listsById.has(row.listId)) {
      listsById.set(row.listId, { id: row.listId, name: row.listId, wordIds: [], sourceCount: 0 });
    }
    const list = listsById.get(row.listId);
    list.sourceCount += 1;
    if (!list.wordIds.includes(id)) list.wordIds.push(id);

    if (!aggregates.has(normalized)) {
      aggregates.set(normalized, {
        id,
        word: cleanText(row.word),
        phonetics: [],
        definitions: [],
        listIds: [],
      });
    }
    const aggregate = aggregates.get(normalized);
    const phonetic = cleanText(row.phonetic);
    const definition = cleanText(row.definition);
    if (phonetic) aggregate.phonetics.push(phonetic);
    if (definition && !aggregate.definitions.includes(definition)) aggregate.definitions.push(definition);
    if (!aggregate.listIds.includes(row.listId)) aggregate.listIds.push(row.listId);
  }

  const lists = [...listsById.values()].sort((a, b) => naturalListCompare(a.id, b.id));
  const words = {};
  for (const aggregate of aggregates.values()) {
    words[aggregate.id] = {
      id: aggregate.id,
      word: aggregate.word,
      phonetic: mostFrequent(aggregate.phonetics),
      definition: aggregate.definitions.join("；"),
      listIds: aggregate.listIds.sort(naturalListCompare),
    };
  }
  return { lists, words };
}

export function extractWorkbookRows(filePath, listId) {
  const workbook = XLSX.readFile(filePath, { cellDates: false, dense: true });
  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: false, defval: "" });
    const headerIndex = rows.findIndex((row) => {
      const cells = row.map(cleanText);
      return cells.includes("单词") && cells.includes("音标") && cells.includes("释义");
    });
    if (headerIndex < 0) continue;
    const headers = rows[headerIndex].map(cleanText);
    const wordIndex = headers.indexOf("单词");
    const phoneticIndex = headers.indexOf("音标");
    const definitionIndex = headers.indexOf("释义");
    const orderIndex = headers.indexOf("序号");
    return rows.slice(headerIndex + 1).flatMap((row, offset) => {
      const word = cleanText(row[wordIndex]);
      if (!word) return [];
      const phonetic = cleanText(row[phoneticIndex]);
      const definition = cleanText(row[definitionIndex]);
      return [{ listId, order: Number(row[orderIndex]) || offset + 1, word, phonetic, definition }];
    });
  }
  throw new Error(`${listId} has no sheet containing 单词/音标/释义 headers`);
}

export function buildCatalog(sourceDir) {
  const filenames = fs.readdirSync(sourceDir).filter((name) => LIST_PATTERN.test(name));
  filenames.sort((a, b) => naturalListCompare(path.basename(a, ".xls"), path.basename(b, ".xls")));
  if (filenames.length !== 49) throw new Error(`Expected 49 word-list workbooks, found ${filenames.length}`);

  const allRows = [];
  const failures = [];
  for (const filename of filenames) {
    const listId = path.basename(filename, path.extname(filename));
    try {
      allRows.push(...extractWorkbookRows(path.join(sourceDir, filename), listId));
    } catch (error) {
      failures.push({ listId, message: error.message });
    }
  }
  if (failures.length) {
    throw new Error(`Workbook validation failed:\n${failures.map((item) => `${item.listId}: ${item.message}`).join("\n")}`);
  }

  const merged = mergeRows(allRows);
  if (merged.lists.length !== 49 || merged.lists.some((list) => list.wordIds.length === 0)) {
    throw new Error("Catalog validation failed: every one of the 49 lists must contain words");
  }
  const sourceCount = allRows.length;
  const uniqueCount = Object.keys(merged.words).length;
  const definitionMergeCount = Object.values(merged.words).filter((word) => word.definition.includes("；")).length;
  const core = { lists: merged.lists, words: merged.words };
  const version = crypto.createHash("sha256").update(JSON.stringify(core)).digest("hex").slice(0, 16);
  const catalog = { version, generatedAt: new Date().toISOString(), ...core };
  const report = {
    version,
    successfulLists: merged.lists.length,
    failures: [],
    sourceCount,
    uniqueCount,
    duplicateCount: sourceCount - uniqueCount,
    definitionMergeCount,
    missingPhoneticCount: allRows.filter((row) => !row.phonetic).length,
    missingDefinitionCount: allRows.filter((row) => !row.definition).length,
    lists: merged.lists.map(({ id, sourceCount: count, wordIds }) => ({
      id,
      sourceCount: count,
      uniqueCount: wordIds.length,
      duplicateCount: count - wordIds.length,
    })),
  };
  return { catalog, report };
}

function main() {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const sourceDir = process.env.WORDLIST_SOURCE_DIR ? path.resolve(process.env.WORDLIST_SOURCE_DIR) : projectRoot;
  const { catalog, report } = buildCatalog(sourceDir);
  const outputDir = path.join(projectRoot, "src", "data");
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, "catalog.json"), `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
  fs.writeFileSync(path.join(outputDir, "catalog-report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  process.stdout.write(`Converted ${report.successfulLists} lists, ${report.sourceCount} rows, ${report.uniqueCount} unique words.\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
