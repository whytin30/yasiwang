# Open Dictionary Audio Cache Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prefer openly licensed British dictionary recordings, download each recording only on first playback, and fall back to existing system speech without interrupting study.

**Architecture:** A resumable Windows-compatible build script discovers licensed recordings through Free Dictionary API, verifies Wikimedia metadata, transcodes approved media to MP3, and emits same-origin assets plus an attribution manifest. The PWA routes audio through a dedicated player and a Workbox cache-first runtime cache; settings expose cache usage, clearing, and searchable attribution.

**Tech Stack:** Node.js 22, `ffmpeg-static`, Free Dictionary API, Wikimedia Commons API, Vite PWA/Workbox, Cache Storage, IndexedDB, Vitest

**Spec:** `docs/superpowers/specs/2026-09-02-dictionary-audio-and-word-flags-design.md`

## Global Constraints

- Use only recordings whose exact file has verifiable CC0, CC BY, or CC BY-SA metadata.
- Prefer `en-GB`; do not scrape commercial dictionary pages.
- Never embed an API secret in the public site.
- Do not prefetch the audio directory during page load or service-worker install.
- A cache hit must not generate an audio network request.
- Missing, offline, rejected-autoplay, and decode-error paths must fall back to existing `speechSynthesis`.
- Audio cache clearing must not touch application shell caches or user learning data.

---

### Task 1: Select and Verify Licensed Pronunciations

**Files:**
- Create: `scripts/lib/pronunciation-source.mjs`
- Create: `tests/pronunciation-source.test.js`
- Modify: `package.json`

**Interfaces:**
- Produces: `chooseBritishPronunciation(entries): { audioUrl, sourceUrl, license }|null`
- Produces: `parseCommonsPageId(sourceUrl): string|null`
- Produces: `fetchCommonsFile(pageId, fetchImpl): Promise<CommonsFile|null>`
- Produces: `isAllowedLicense(name): boolean`
- `CommonsFile = { downloadUrl, sourcePageUrl, author, licenseName, licenseUrl, originalFormat }`

- [ ] **Step 1: Add fixture-driven failing tests**

Use in-test JSON objects rather than live network calls. Cover British-before-American selection, rejection when `sourceUrl` or license is missing, page-ID parsing, allowed-license normalization, and Commons metadata extraction from `imageinfo[0].extmetadata`.

```js
expect(isAllowedLicense("CC BY-SA 4.0")).toBe(true);
expect(isAllowedLicense("CC BY-NC 4.0")).toBe(false);
expect(parseCommonsPageId("https://commons.wikimedia.org/w/index.php?curid=12345")).toBe("12345");
```

- [ ] **Step 2: Run the focused test and verify failure**

Run: `pnpm vitest run tests/pronunciation-source.test.js`

Expected: FAIL because the source module does not exist.

- [ ] **Step 3: Implement pure selection and Commons metadata lookup**

Select only phonetic entries with nonempty `audio`, `sourceUrl`, and license fields, rank URLs containing `-uk`/`_gb_`/`en-gb` first, and reject non-open licenses. Resolve exact download URL and attribution through `https://commons.wikimedia.org/w/api.php` using `action=query`, `prop=imageinfo`, `iiprop=url|extmetadata`, `format=json`, and the parsed page ID. Convert Wikimedia artist HTML to plain text with a small tested helper; never inject returned HTML into the app.

- [ ] **Step 4: Run the focused test and verify success**

Run: `pnpm vitest run tests/pronunciation-source.test.js`

Expected: all source-selection tests PASS.

- [ ] **Step 5: Commit source verification**

```bash
git add scripts/lib/pronunciation-source.mjs tests/pronunciation-source.test.js package.json
git commit -m "feat: verify open pronunciation sources"
```

---

### Task 2: Build a Resumable Audio Acquisition Pipeline

**Files:**
- Create: `scripts/build-pronunciation-catalog.mjs`
- Create: `tests/pronunciation-builder.test.js`
- Create: `pwa-public/audio/words/.gitkeep`
- Create: `src/data/audio-manifest.json`
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`

**Interfaces:**
- Consumes: Task 1 source helpers
- Produces command: `pnpm audio:catalog -- [--limit N] [--word WORD]`
- Produces manifest: `{ version, generatedAt, entries: Record<wordId, AudioEntry> }`
- `AudioEntry = { path, accent, sourcePageUrl, author, licenseName, licenseUrl, sha256, bytes }`

- [ ] **Step 1: Write failing pipeline tests with injected fetch and transcoder**

Create a two-word temporary catalog: one licensed word and one missing phrase. Stub dictionary and Commons responses, inject a fake transcoder that writes deterministic bytes, and assert only the licensed word appears in the manifest. Run the builder twice and assert the second run performs no media download when hash/source metadata is unchanged.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `pnpm vitest run tests/pronunciation-builder.test.js`

Expected: FAIL because the acquisition script does not exist.

- [ ] **Step 3: Add dependencies and the resumable implementation**

Add `ffmpeg-static` as a development dependency and `"audio:catalog": "node scripts/build-pronunciation-catalog.mjs"`. Export the builder function for tests and execute CLI code only when the module is the entry point. Process at most three words concurrently, use exponential retry for 429/5xx responses, write progress atomically after each completed batch, and skip entries whose source URL and output file already match the manifest.

Use `child_process.execFile(ffmpegPath, ["-y", "-i", input, "-vn", "-codec:a", "libmp3lame", "-b:a", "48k", output])`. Write to a temporary filename and rename only after successful conversion. Compute SHA-256 and byte size after conversion.

- [ ] **Step 4: Run the focused test and a one-word real probe**

Run: `pnpm vitest run tests/pronunciation-builder.test.js`

Run: `pnpm audio:catalog -- --word hello`

Expected: test PASS; the probe either creates one licensed manifest entry and MP3 or records a clean no-source result without crashing.

- [ ] **Step 5: Commit the acquisition pipeline and sample manifest**

```bash
git add package.json pnpm-lock.yaml scripts/build-pronunciation-catalog.mjs tests/pronunciation-builder.test.js pwa-public/audio/words/.gitkeep src/data/audio-manifest.json
git commit -m "feat: acquire licensed dictionary recordings"
```

---

### Task 3: Route Playback Through Dictionary Audio with System Fallback

**Files:**
- Create: `src/services/audio-service.js`
- Create: `tests/audio-service.test.js`
- Modify: `src/main.js`

**Interfaces:**
- Produces: `createAudioService({ manifest, fallbackSpeech, AudioCtor = Audio, cacheStorage = caches })`
- Produces: `play(word, speechOptions): Promise<"dictionary"|"system">`
- Produces: `stop(): void`
- Consumes: `word.id`, manifest entries, and existing `speech.speak(text, options)`

- [ ] **Step 1: Write failing playback tests**

With fake audio objects, assert a manifest hit resolves `"dictionary"` after successful playback; a missing entry calls fallback once; `play()` rejection and `error` events delete the bad cached request and call fallback once; starting another word pauses the prior audio.

```js
expect(await audio.play({ id: "w-hotel", word: "hotel" }, options)).toBe("dictionary");
expect(fallbackSpeech.speak).not.toHaveBeenCalled();
```

- [ ] **Step 2: Run the focused test and verify failure**

Run: `pnpm vitest run tests/audio-service.test.js`

Expected: FAIL because the audio service does not exist.

- [ ] **Step 3: Implement single-settlement playback and fallback**

Resolve manifest paths with `new URL(entry.path, document.baseURI)`. Attach `ended`, `error`, and rejected-`play()` handling before calling `play`. Guard fallback with a local boolean so error plus promise rejection cannot speak twice. On failure, delete that request from the dedicated runtime cache when Cache Storage is available, then invoke existing speech with the original word and settings.

- [ ] **Step 4: Replace direct study speech calls**

Instantiate both services in `main.js`. Route autoplay and replay through `audio.play(word, { rate, voiceId })`; keep voice preview on system speech because it is specifically previewing the chosen local voice. Stop both services when exiting a session or changing routes.

- [ ] **Step 5: Run service and smoke tests**

Run: `pnpm vitest run tests/audio-service.test.js tests/speech-service.test.js tests/smoke.test.js`

Expected: all focused tests PASS.

- [ ] **Step 6: Commit playback integration**

```bash
git add src/services/audio-service.js src/main.js tests/audio-service.test.js
git commit -m "feat: prefer dictionary audio with speech fallback"
```

---

### Task 4: Configure First-Play-Only Runtime Caching

**Files:**
- Modify: `vite.pwa.config.js`
- Modify: `vite.pages.config.js`
- Modify: `tests/pages-deployment.test.js`

**Interfaces:**
- Produces cache name: `dictionary-audio-v1`
- Matches: same-origin requests whose pathname contains `/audio/words/` and ends in `.mp3`
- Strategy: Workbox `CacheFirst`

- [ ] **Step 1: Write a failing deployment-config test**

Assert both Vite PWA configs contain a runtime caching rule with `CacheFirst`, `dictionary-audio-v1`, and a matcher scoped to MP3 files under `audio/words`. Assert MP3 is not added to `globPatterns`, preventing install-time prefetch.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `pnpm vitest run tests/pages-deployment.test.js`

Expected: FAIL because runtime audio caching is absent.

- [ ] **Step 3: Add identical runtime rules to both builds**

```js
runtimeCaching: [{
  urlPattern: ({ url }) => url.origin === self.location.origin
    && url.pathname.includes("/audio/words/")
    && url.pathname.endsWith(".mp3"),
  handler: "CacheFirst",
  options: { cacheName: "dictionary-audio-v1" },
}],
```

Keep existing app-shell precache patterns unchanged so audio is requested only by playback.

- [ ] **Step 4: Run test and inspect the built service worker**

Run: `pnpm vitest run tests/pages-deployment.test.js`

Run: `pnpm build:pages`

Run: `rg -n "dictionary-audio-v1|audio/words" dist-pages/sw.js`

Expected: test and build PASS; service worker contains the cache name and route.

- [ ] **Step 5: Commit runtime caching**

```bash
git add vite.pwa.config.js vite.pages.config.js tests/pages-deployment.test.js
git commit -m "feat: cache dictionary audio after first playback"
```

---

### Task 5: Expose Cache Controls and Attribution

**Files:**
- Create: `src/data/audio-cache-store.js`
- Create: `tests/audio-cache-store.test.js`
- Create: `src/services/audio-cache-service.js`
- Create: `tests/audio-cache-service.test.js`
- Create: `src/ui/attribution-view.js`
- Create: `tests/attribution-view.test.js`
- Modify: `src/ui/settings-view.js`
- Modify: `tests/settings-view.test.js`
- Modify: `src/main.js`
- Modify: `src/styles.css`

**Interfaces:**
- Produces: `createAudioCacheStore({ dbName }): { replace(entries), getAll(), clear() }`
- Produces: `getAudioCacheStats(cacheStorage): Promise<{ count: number, bytes: number }>`
- Produces: `clearAudioCache(cacheStorage): Promise<void>`
- Produces: `renderAttributions(container, { entries, query }, actions)`
- Modifies: `renderSettings(..., audioCacheStats)` with `actions.clearAudioCache` and `actions.openAttributions`

- [ ] **Step 1: Write failing cache-store and cache-service tests**

Use `fake-indexeddb` to verify that the dedicated `vocabulary-audio-cache-meta` database replaces, reads, and clears per-request `{ url, bytes, cachedAt }` rows without touching the progress database. Fake a named Cache Storage containing two responses and assert reconciliation writes exact rows and returns exact count/byte totals. Assert clearing deletes only `dictionary-audio-v1`, leaves `workbox-precache` untouched, and clears only the audio metadata database.

- [ ] **Step 2: Write failing settings and attribution tests**

Assert settings renders human-readable cache size, a clear button, and an attribution entry. Assert attribution search matches word and author, escapes all manifest strings, and links only validated `https:` source/license URLs.

- [ ] **Step 3: Run focused tests and verify failure**

Run: `pnpm vitest run tests/audio-cache-store.test.js tests/audio-cache-service.test.js tests/settings-view.test.js tests/attribution-view.test.js`

Expected: FAIL because cache controls and attribution view do not exist.

- [ ] **Step 4: Implement services and views**

Calculate response size from `Content-Length` when valid, otherwise clone and read `blob().size`. Reconcile the IndexedDB index from the actual named Cache Storage whenever settings opens, so iOS eviction cannot leave stale totals. Format bytes as KB/MB in the settings view. Confirm once before clearing; reload stats after clearing. Render attribution entries from the manifest only through `escapeHtml`, and validate URLs with `new URL(value).protocol === "https:"` before producing links.

- [ ] **Step 5: Integrate the settings subview**

Load cache stats on settings entry, provide clear and attribution actions, and preserve bottom navigation behavior. The attribution view gets a back button and client-side search; it must not fetch any external metadata at runtime.

- [ ] **Step 6: Run focused tests and full suite**

Run: `pnpm vitest run tests/audio-cache-store.test.js tests/audio-cache-service.test.js tests/settings-view.test.js tests/attribution-view.test.js`

Run: `pnpm test:run`

Expected: all tests PASS.

- [ ] **Step 7: Commit cache management and attribution**

```bash
git add src/data/audio-cache-store.js src/services/audio-cache-service.js src/ui/attribution-view.js src/ui/settings-view.js src/main.js src/styles.css tests/audio-cache-store.test.js tests/audio-cache-service.test.js tests/attribution-view.test.js tests/settings-view.test.js
git commit -m "feat: manage audio cache and recording attribution"
```

---

### Task 6: Acquire the Corpus and Verify Production Behavior

**Files:**
- Modify: `src/data/audio-manifest.json`
- Create: `pwa-public/audio/words/*.mp3`
- Modify: `docs/iphone-usage.md`

**Interfaces:**
- Consumes: `pnpm audio:catalog`
- Produces: licensed static audio corpus and complete attribution manifest

- [ ] **Step 1: Run the resumable full acquisition**

Run: `pnpm audio:catalog`

Expected: command exits 0, reports licensed coverage/missing/error counts, and can be safely rerun without redownloading completed entries.

- [ ] **Step 2: Audit every emitted file and attribution record**

Run a Node validation command supplied by the builder's `--verify` mode:

`pnpm audio:catalog -- --verify`

Expected: every manifest path exists, every SHA-256 and byte count matches, every license is allowed, every source/license URL is HTTPS, and no unreferenced MP3 remains.

- [ ] **Step 3: Document iPhone behavior**

Update `docs/iphone-usage.md` with first-play caching, system-voice fallback, the possibility of iOS cache eviction, cache clearing, attribution access, and the fact that backups exclude audio files.

- [ ] **Step 4: Run all automated verification**

Run: `pnpm test:run`

Run: `pnpm build:pwa`

Run: `pnpm build:pages`

Expected: all tests PASS; both builds exit 0; generated MP3 files are absent from Workbox precache entries but present in `dist-pages/audio/words`.

- [ ] **Step 5: Perform browser and iPhone checks**

In a browser, clear site data, play one covered word, confirm exactly one MP3 request, switch offline, and replay successfully. Play one uncovered phrase offline and confirm system speech. On iPhone PWA, repeat covered replay, cache-size display, audio-cache clearing, star/mastered flows, and backup round trip.

- [ ] **Step 6: Commit generated corpus and documentation**

```bash
git add src/data/audio-manifest.json pwa-public/audio/words docs/iphone-usage.md
git commit -m "feat: publish licensed dictionary pronunciation corpus"
```

- [ ] **Step 7: Push and verify GitHub Pages**

Push the feature commits through the repository's existing integration flow, wait for `.github/workflows/pages.yml`, then verify `https://whytin30.github.io/yasiwang/` loads the new build and performs the same first-play/offline replay check.
