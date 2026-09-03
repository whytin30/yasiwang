const OPEN_LICENSE = /^(cc0(?:\s*1\.0)?|cc\s*by(?:-sa)?(?:\s+\d+(?:\.\d+)?)?(?:\s+[a-z]{2,}(?:-[a-z]+)?)?)$/i;

export function isAllowedLicense(name) {
  return OPEN_LICENSE.test(String(name ?? "").trim().replaceAll("_", " "));
}

export function parseCommonsPageId(sourceUrl) {
  try {
    const url = new URL(sourceUrl);
    return url.hostname.endsWith("wikimedia.org") ? url.searchParams.get("curid") : null;
  } catch { return null; }
}

function accentScore(value) {
  return /(?:-uk|_gb_|en-gb|\/gb\/)/i.test(value) ? 1 : 0;
}

export function chooseBritishPronunciation(entries = []) {
  return entries
    .filter((entry) => entry?.audio && entry?.sourceUrl && isAllowedLicense(entry?.license))
    .map((entry) => ({ audioUrl: entry.audio, sourceUrl: entry.sourceUrl, license: entry.license, score: accentScore(`${entry.audio} ${entry.text ?? ""}`) }))
    .sort((left, right) => right.score - left.score)[0] ?? null;
}

export function plainText(value) {
  return String(value ?? "").replace(/<[^>]*>/g, " ").replace(/&(?:amp|quot|#39|lt|gt);/g, (entity) => ({ "&amp;": "&", "&quot;": '"', "&#39;": "'", "&lt;": "<", "&gt;": ">" })[entity]).replace(/\s+/g, " ").trim();
}

function commonsPages(payload) {
  const pages = payload.query?.pages;
  return Array.isArray(pages) ? pages : Object.entries(pages ?? {}).map(([pageid, page]) => ({ pageid, ...page }));
}

function commonsFileFromPage(page) {
  const info = page?.imageinfo?.[0]; const metadata = info?.extmetadata ?? {};
  const licenseName = plainText(metadata.LicenseShortName?.value);
  const licenseUrl = metadata.LicenseUrl?.value;
  if (!info?.url || !info?.descriptionurl || !isAllowedLicense(licenseName) || !/^https:\/\//.test(licenseUrl ?? "")) return null;
  return { downloadUrl: info.url, sourcePageUrl: info.descriptionurl, author: plainText(metadata.Artist?.value), licenseName, licenseUrl, originalFormat: (info.mime?.split("/")[1] ?? info.url.split(".").pop() ?? "").toLowerCase() };
}

function commonsFileFromResponse(payload) { return commonsFileFromPage(commonsPages(payload)[0]); }

export function parseCommonsFilesByTitle(payload) {
  const files = new Map();
  for (const page of commonsPages(payload)) { const file = commonsFileFromPage(page); if (file && page.title) files.set(page.title.toLowerCase(), file); }
  return files;
}

async function fetchCommonsFileWithParams(params, fetchImpl) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({ action: "query", prop: "imageinfo", iiprop: "url|extmetadata", format: "json", ...params });
  const response = await fetchImpl(url);
  if (!response.ok) return null;
  return commonsFileFromResponse(await response.json());
}

export async function fetchCommonsFile(pageId, fetchImpl = fetch) { return pageId ? fetchCommonsFileWithParams({ pageids: pageId }, fetchImpl) : null; }
export async function fetchCommonsFileByTitle(fileTitle, fetchImpl = fetch) { return /^File:[^/]+$/i.test(fileTitle ?? "") ? fetchCommonsFileWithParams({ titles: fileTitle }, fetchImpl) : null; }

export function parseWiktionaryAudioTemplates(wikitext) {
  const source = String(wikitext ?? ""); const englishHeader = /(?:^|\n)==\s*English\s*==\s*\n?/i.exec(source);
  if (!englishHeader) return [];
  const start = englishHeader.index + englishHeader[0].length; const followingLanguage = source.slice(start).search(/\n==[^=]/);
  const section = source.slice(start, followingLanguage < 0 ? undefined : start + followingLanguage); const entries = [];
  for (const match of section.matchAll(/\{\{\s*audio\s*\|([^{}]+)\}\}/gi)) {
    const parts = match[1].split("|").map((part) => part.trim()); const [language, filename] = parts;
    if (language.toLowerCase() !== "en" || !filename || /[\\/]/.test(filename)) continue;
    const label = parts.slice(2).join(" ").toLowerCase(); const filenameLabel = filename.toLowerCase();
    const british = /(?:\b|[-_])(uk|gb)(?:\b|[-_])|british|en-(uk|gb)/.test(`${label} ${filenameLabel}`);
    entries.push({ fileTitle: `File:${filename.replace(/^File:/i, "")}`, accent: british ? "en-GB" : "en-US", score: british ? 1 : 0 });
  }
  return entries.sort((left, right) => right.score - left.score || left.fileTitle.localeCompare(right.fileTitle)).map(({ fileTitle, accent }) => ({ fileTitle, accent }));
}

export function parseWiktionaryQueryPages(payload, requestedWords = []) {
  const query = payload?.query ?? {}; const aliases = new Map();
  for (const link of [...(query.normalized ?? []), ...(query.redirects ?? [])]) if (link.from && link.to) aliases.set(link.from.toLowerCase(), link.to);
  const resolve = (title) => { let current = title; const seen = new Set(); while (aliases.has(current.toLowerCase()) && !seen.has(current.toLowerCase())) { seen.add(current.toLowerCase()); current = aliases.get(current.toLowerCase()); } return current; };
  const pages = new Map(commonsPages(payload).filter((page) => page.title).map((page) => [page.title.toLowerCase(), page])); const recordings = new Map();
  for (const word of requestedWords) {
    const page = pages.get(resolve(word).toLowerCase()); const content = page?.revisions?.[0]?.slots?.main?.content ?? page?.revisions?.[0]?.slots?.main?.["*"] ?? page?.revisions?.[0]?.["*"] ?? "";
    recordings.set(word, page?.missing ? [] : parseWiktionaryAudioTemplates(content));
  }
  return recordings;
}
