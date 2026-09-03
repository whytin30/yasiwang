import { createHash } from "node:crypto";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chooseBritishPronunciation, fetchCommonsFile, isAllowedLicense, parseCommonsFilesByTitle, parseCommonsPageId, parseWiktionaryQueryPages } from "./lib/pronunciation-source.mjs";

const execFile = promisify(execFileCallback);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const API_HEADERS = { "User-Agent": "jian19-vocabulary-pwa-audio-catalog/1.0 (open-license verification)" };
const FREE_DICTIONARY_FAILURE_THRESHOLD = 3;
const DISCOVERY_BATCH_SIZE = 30;
const readJson = async (path, fallback) => { try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; } };
async function retry(action, attempts = 3) { let error; for (let i = 0; i < attempts; i += 1) { try { const result = await action(); if (!result || result.ok !== false || ![429, 500, 502, 503, 504].includes(result.status)) return result; error = new Error(`HTTP ${result.status}`); } catch (caught) { error = caught; } await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** i)); } throw error; }
function createFreeDictionaryBreaker(threshold = FREE_DICTIONARY_FAILURE_THRESHOLD) {
  let consecutiveFailures = 0; let inFlight = 0; let open = false;
  return {
    tryStart() { if (open || consecutiveFailures + inFlight >= threshold) return false; inFlight += 1; return true; },
    recordSuccess() { inFlight -= 1; consecutiveFailures = 0; },
    recordFailure() { inFlight -= 1; consecutiveFailures += 1; if (consecutiveFailures >= threshold) open = true; },
  };
}
function isServerFailure(response) { return response?.ok === false && Number(response.status) >= 500 && Number(response.status) <= 599; }
async function defaultTranscode(input, output) { const { default: ffmpegPath } = await import("ffmpeg-static"); await execFile(ffmpegPath, ["-y", "-i", input, "-vn", "-codec:a", "libmp3lame", "-b:a", "48k", output]); }
async function atomicJson(path, value) { await mkdir(dirname(path), { recursive: true }); const temp = `${path}.tmp`; await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`); await rename(temp, path); }
function outputName(wordId) { return `${createHash("sha256").update(wordId).digest("hex").slice(0, 24)}.mp3`; }
function chunks(items, size = DISCOVERY_BATCH_SIZE) { const output = []; for (let index = 0; index < items.length; index += size) output.push(items.slice(index, index + size)); return output; }
async function findWiktionaryRecordings(words, fetchImpl) {
  const recordings = new Map();
  for (const batch of chunks(words)) {
    const requestedWords = batch.map(({ word }) => word);
    const url = new URL("https://en.wiktionary.org/w/api.php");
    url.search = new URLSearchParams({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", titles: requestedWords.join("|"), redirects: "1", format: "json", formatversion: "2", origin: "*" });
    let response;
    try { response = await retry(() => fetchImpl(url, { headers: API_HEADERS })); } catch { for (const word of requestedWords) recordings.set(word, { commons: null, error: true }); continue; }
    if (!response.ok) { for (const word of requestedWords) recordings.set(word, { commons: null, error: isServerFailure(response) }); continue; }
    let templatesByWord;
    try { templatesByWord = parseWiktionaryQueryPages(await response.json(), requestedWords); } catch { for (const word of requestedWords) recordings.set(word, { commons: null, error: true }); continue; }
    const fileTitles = [...new Set([...templatesByWord.values()].flat().map(({ fileTitle }) => fileTitle))]; const filesByTitle = new Map();
    let commonsError = false;
    for (const titleBatch of chunks(fileTitles)) {
      if (titleBatch.length === 0) continue;
      const commonsUrl = new URL("https://commons.wikimedia.org/w/api.php");
      commonsUrl.search = new URLSearchParams({ action: "query", prop: "imageinfo", iiprop: "url|extmetadata", titles: titleBatch.join("|"), format: "json", formatversion: "2" });
      try {
        const commonsResponse = await retry(() => fetchImpl(commonsUrl, { headers: API_HEADERS }));
        if (commonsResponse.ok) for (const [title, file] of parseCommonsFilesByTitle(await commonsResponse.json())) filesByTitle.set(title, file);
        else if (isServerFailure(commonsResponse)) commonsError = true;
      } catch { commonsError = true; }
    }
    for (const word of requestedWords) {
      const templates = templatesByWord.get(word) ?? [];
      const template = templates.find(({ fileTitle }) => filesByTitle.has(fileTitle.toLowerCase()));
      recordings.set(word, { commons: template ? { ...filesByTitle.get(template.fileTitle.toLowerCase()), accent: template.accent } : null, error: commonsError });
    }
  }
  return recordings;
}

async function discoverFreeDictionary(word, { fetchImpl, freeDictionary }) {
  let commons = null; let dictionary = null;
  if (freeDictionary.tryStart()) {
    try {
      dictionary = await retry(() => fetchImpl(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.word)}`, { headers: API_HEADERS }));
      if (isServerFailure(dictionary)) freeDictionary.recordFailure(); else freeDictionary.recordSuccess();
    } catch { freeDictionary.recordFailure(); }
  }
  if (dictionary?.ok) {
    try {
      const definitions = await dictionary.json(); const phonetics = definitions.flatMap((entry) => entry.phonetics ?? []); const chosen = chooseBritishPronunciation(phonetics);
      if (chosen) commons = await fetchCommonsFile(parseCommonsPageId(chosen.sourceUrl), (request) => fetchImpl(request, { headers: API_HEADERS }));
    } catch { /* direct Wiktionary is the verified fallback */ }
  }
  return { commons };
}

async function acquireWord(word, { commons, entries, audioDir, fetchImpl, transcode }) {
  try {
    if (!commons) return { kind: "missing" };
    const file = join(audioDir, outputName(word.id)); const prior = entries[word.id];
    if (prior?.sourcePageUrl === commons.sourcePageUrl) { try { const bytes = await readFile(file); if (sha256(bytes) === prior.sha256) return { kind: "resumed" }; } catch { /* recreate missing asset */ } }
    const media = await retry(() => fetchImpl(commons.downloadUrl)); if (!media.ok) throw new Error(`media HTTP ${media.status}`);
    const input = `${file}.source`; const temp = `${file}.tmp.mp3`; await writeFile(input, Buffer.from(await media.arrayBuffer()));
    try {
      await transcode(input, temp); const bytes = await readFile(temp); await rename(temp, file);
      return { kind: "licensed", entry: { word: word.word, path: `/audio/words/${outputName(word.id)}`, accent: commons.accent ?? "en-GB", sourcePageUrl: commons.sourcePageUrl, author: commons.author, licenseName: commons.licenseName, licenseUrl: commons.licenseUrl, sha256: sha256(bytes), bytes: bytes.length } };
    } finally { await rm(input, { force: true }); await rm(temp, { force: true }); }
  } catch { return { kind: "error" }; }
}

async function runWorkerPool(items, action, limit = 3) {
  const results = new Array(items.length); let nextIndex = 0;
  const worker = async () => { while (nextIndex < items.length) { const index = nextIndex; nextIndex += 1; results[index] = await action(items[index], index); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function buildPronunciationCatalog({ catalog, rootDir = root, fetchImpl = fetch, transcode = defaultTranscode, words, limit } = {}) {
  const sourceCatalog = catalog ?? await readJson(join(rootDir, "src/data/catalog.json"), { words: {} });
  const manifestPath = join(rootDir, "src/data/audio-manifest.json"); const audioDir = join(rootDir, "pwa-public/audio/words");
  await mkdir(audioDir, { recursive: true }); const oldManifest = await readJson(manifestPath, { version: 1, entries: {} });
  const manifest = { version: 1, generatedAt: new Date().toISOString(), entries: { ...oldManifest.entries } }; const target = Object.values(sourceCatalog.words ?? {}).filter((word) => !words || words.includes(word.word)).slice(0, limit ?? Infinity);
  const summary = { total: target.length, licensed: 0, missing: 0, errors: 0, resumed: 0 };
  const freeDictionary = createFreeDictionaryBreaker();
  const discoveries = await runWorkerPool(target, (word) => discoverFreeDictionary(word, { fetchImpl, freeDictionary }));
  const fallbackWords = target.filter((_word, index) => !discoveries[index].commons);
  for (const batch of chunks(fallbackWords)) {
    const recordings = await findWiktionaryRecordings(batch, fetchImpl);
    for (const word of batch) { const discovery = discoveries[target.indexOf(word)]; const recording = recordings.get(word.word) ?? { commons: null, error: false }; discovery.commons = recording.commons; discovery.error = recording.error; }
  }
  const results = new Array(target.length);
  let nextIndex = 0;
  let nextToMerge = 0;
  let pendingPersist = 0;
  let wakeCoordinator;
  const signalCoordinator = () => { wakeCoordinator?.(); wakeCoordinator = undefined; };
  const worker = async () => {
    while (nextIndex < target.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = discoveries[index].error ? { kind: "error" } : await acquireWord(target[index], { commons: discoveries[index].commons, entries: manifest.entries, audioDir, fetchImpl, transcode });
      signalCoordinator();
    }
  };
  const workers = Array.from({ length: Math.min(3, target.length) }, () => worker());
  while (nextToMerge < target.length) {
    while (results[nextToMerge]) {
      const result = results[nextToMerge]; const word = target[nextToMerge];
      if (result.kind === "licensed") { manifest.entries[word.id] = result.entry; summary.licensed += 1; }
      else if (result.kind === "resumed") { summary.resumed += 1; summary.licensed += 1; }
      else summary[result.kind === "missing" ? "missing" : "errors"] += 1;
      nextToMerge += 1;
      pendingPersist += 1;
      if (pendingPersist === 3) { await atomicJson(manifestPath, manifest); pendingPersist = 0; }
    }
    if (nextToMerge < target.length) await new Promise((resolve) => { wakeCoordinator = resolve; });
  }
  await Promise.all(workers);
  if (pendingPersist > 0 || target.length === 0) await atomicJson(manifestPath, manifest);
  return { ...manifest, summary };
}

export async function verifyPronunciationCatalog({ rootDir = root } = {}) {
  const manifest = await readJson(join(rootDir, "src/data/audio-manifest.json"), { entries: {} }); const audioDir = join(rootDir, "pwa-public/audio/words"); const names = new Set();
  for (const entry of Object.values(manifest.entries)) { if (!entry.path?.startsWith("/audio/words/") || !isAllowedLicense(entry.licenseName) || !/^https:\/\//.test(entry.sourcePageUrl ?? "") || !/^https:\/\//.test(entry.licenseUrl ?? "")) throw new Error("Invalid attribution record"); const file = join(rootDir, "pwa-public", entry.path); const bytes = await readFile(file); if (bytes.length !== entry.bytes || sha256(bytes) !== entry.sha256) throw new Error(`Invalid audio asset: ${entry.path}`); names.add(entry.path.split("/").pop()); }
  const { readdir } = await import("node:fs/promises"); for (const name of await readdir(audioDir)) if (name.endsWith(".mp3") && !names.has(name)) throw new Error(`Unreferenced audio asset: ${name}`); return { count: names.size, bytes: [...Object.values(manifest.entries)].reduce((sum, entry) => sum + entry.bytes, 0) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((arg) => arg !== "--"); const wordIndex = args.indexOf("--word"); const limitIndex = args.indexOf("--limit");
  if (args.includes("--verify")) console.log(JSON.stringify(await verifyPronunciationCatalog()));
  else console.log(JSON.stringify((await buildPronunciationCatalog({ words: wordIndex >= 0 ? [args[wordIndex + 1]] : undefined, limit: limitIndex >= 0 ? Number(args[limitIndex + 1]) : undefined })).summary));
}
