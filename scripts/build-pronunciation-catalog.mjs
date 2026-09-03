import { createHash } from "node:crypto";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chooseBritishPronunciation, fetchCommonsFile, isAllowedLicense, parseCommonsPageId } from "./lib/pronunciation-source.mjs";

const execFile = promisify(execFileCallback);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = async (path, fallback) => { try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; } };
async function retry(action, attempts = 3) { let error; for (let i = 0; i < attempts; i += 1) { try { const result = await action(); if (!result || result.ok !== false || ![429, 500, 502, 503, 504].includes(result.status)) return result; error = new Error(`HTTP ${result.status}`); } catch (caught) { error = caught; } await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** i)); } throw error; }
async function defaultTranscode(input, output) { const { default: ffmpegPath } = await import("ffmpeg-static"); await execFile(ffmpegPath, ["-y", "-i", input, "-vn", "-codec:a", "libmp3lame", "-b:a", "48k", output]); }
async function atomicJson(path, value) { await mkdir(dirname(path), { recursive: true }); const temp = `${path}.tmp`; await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`); await rename(temp, path); }
function outputName(wordId) { return `${createHash("sha256").update(wordId).digest("hex").slice(0, 24)}.mp3`; }

export async function buildPronunciationCatalog({ catalog, rootDir = root, fetchImpl = fetch, transcode = defaultTranscode, words, limit } = {}) {
  const sourceCatalog = catalog ?? await readJson(join(rootDir, "src/data/catalog.json"), { words: {} });
  const manifestPath = join(rootDir, "src/data/audio-manifest.json"); const audioDir = join(rootDir, "pwa-public/audio/words");
  await mkdir(audioDir, { recursive: true }); const oldManifest = await readJson(manifestPath, { version: 1, entries: {} });
  const manifest = { version: 1, generatedAt: new Date().toISOString(), entries: { ...oldManifest.entries } }; const target = Object.values(sourceCatalog.words ?? {}).filter((word) => !words || words.includes(word.word)).slice(0, limit ?? Infinity);
  const summary = { total: target.length, licensed: 0, missing: 0, errors: 0, resumed: 0 };
  for (const word of target) {
    try {
      const dictionary = await retry(() => fetchImpl(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.word)}`));
      if (!dictionary.ok) { summary.missing += 1; continue; }
      const definitions = await dictionary.json(); const phonetics = definitions.flatMap((entry) => entry.phonetics ?? []); const chosen = chooseBritishPronunciation(phonetics);
      if (!chosen) { summary.missing += 1; continue; }
      const commons = await fetchCommonsFile(parseCommonsPageId(chosen.sourceUrl), fetchImpl);
      if (!commons) { summary.missing += 1; continue; }
      const file = join(audioDir, outputName(word.id)); const prior = manifest.entries[word.id];
      if (prior?.sourcePageUrl === commons.sourcePageUrl) { try { const bytes = await readFile(file); if (sha256(bytes) === prior.sha256) { summary.resumed += 1; summary.licensed += 1; continue; } } catch { /* recreate missing asset */ } }
      const media = await retry(() => fetchImpl(commons.downloadUrl)); if (!media.ok) throw new Error(`media HTTP ${media.status}`);
      const input = `${file}.source`; const temp = `${file}.tmp.mp3`; await writeFile(input, Buffer.from(await media.arrayBuffer()));
      try { await transcode(input, temp); const bytes = await readFile(temp); await rename(temp, file); manifest.entries[word.id] = { word: word.word, path: `/audio/words/${outputName(word.id)}`, accent: "en-GB", sourcePageUrl: commons.sourcePageUrl, author: commons.author, licenseName: commons.licenseName, licenseUrl: commons.licenseUrl, sha256: sha256(bytes), bytes: bytes.length }; summary.licensed += 1; } finally { await rm(input, { force: true }); await rm(temp, { force: true }); }
    } catch { summary.errors += 1; }
    await atomicJson(manifestPath, manifest);
  }
  await atomicJson(manifestPath, manifest); return { ...manifest, summary };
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
