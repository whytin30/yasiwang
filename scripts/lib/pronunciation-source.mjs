const OPEN_LICENSE = /^(cc0(?:\s*1\.0)?|cc\s*by(?:-sa)?\s*\d+(?:\.\d+)?)$/i;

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

export async function fetchCommonsFile(pageId, fetchImpl = fetch) {
  if (!pageId) return null;
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({ action: "query", prop: "imageinfo", iiprop: "url|extmetadata", format: "json", pageids: pageId });
  const response = await fetchImpl(url);
  if (!response.ok) return null;
  const page = Object.values((await response.json()).query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0]; const metadata = info?.extmetadata ?? {};
  const licenseName = plainText(metadata.LicenseShortName?.value);
  const licenseUrl = metadata.LicenseUrl?.value;
  if (!info?.url || !info?.descriptionurl || !isAllowedLicense(licenseName) || !/^https:\/\//.test(licenseUrl ?? "")) return null;
  return { downloadUrl: info.url, sourcePageUrl: info.descriptionurl, author: plainText(metadata.Artist?.value), licenseName, licenseUrl, originalFormat: (info.mime?.split("/")[1] ?? info.url.split(".").pop() ?? "").toLowerCase() };
}
