# Multi-List Vocabulary PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and publish an offline-capable iPhone PWA that imports 49 legacy Excel word lists, shares progress for duplicate words, schedules Ebbinghaus reviews, maintains a wrong-word collection, and supports portable backups.

**Architecture:** A Vite-built vanilla JavaScript application serves only static files at runtime. A Node build script parses legacy `.xls` files into a versioned read-only JSON catalog; browser modules keep versioned user progress in IndexedDB and expose scheduling, session, speech, and backup services to focused UI views.

**Tech Stack:** HTML, CSS, JavaScript modules with JSDoc types, Vite, Vitest, SheetJS `xlsx` for build-time `.xls` parsing, `idb` for IndexedDB, `fake-indexeddb` for tests, `vite-plugin-pwa`, Web Speech API, Web Share API.

**Spec:** `docs/superpowers/specs/2026-08-29-vocabulary-pwa-design.md`

## Global Constraints

- Runtime is a public static HTTPS PWA with no account, server database, automatic cloud sync, or scheduled push notifications.
- Import exactly the 49 filenames matching `^\d+\.\d+(?:-\d+)?\.xls$`; exclude numeric index files and the five Chinese support workbooks.
- List names are filenames without `.xls`, sorted by numeric segments.
- Words share global progress after Unicode normalization, trimming, and case folding; definitions are deduplicated and joined with `；`.
- Review intervals are 5 minutes, 30 minutes, 12 hours, 1 day, 2 days, 4 days, 7 days, 15 days, 30 days, and 60 days.
- “认识” advances, “模糊” retreats one stage and marks wrong, and “忘记” resets to stage 0 and marks wrong.
- Three consecutive “认识” answers remove a marked word from the wrong-word collection.
- User data remains in IndexedDB and is mutated immediately after every rating.
- Source `.xls` files are read-only inputs and must never be overwritten.
- All 49 lists must pass conversion validation before a production build can succeed.

---

## File Structure

- `package.json`, `pnpm-lock.yaml`, `vite.config.js`: project scripts, locked dependencies, PWA build configuration.
- `index.html`, `src/styles.css`, `src/main.js`: application shell, responsive visual system, and router/bootstrap.
- `scripts/build-word-catalog.mjs`: workbook discovery, parsing, normalization, merge, validation, JSON/report output.
- `src/data/catalog.json`, `src/data/catalog-report.json`: generated read-only application data and auditable conversion report.
- `src/domain/scheduler.js`, `src/domain/session-builder.js`: pure review and queue rules.
- `src/data/progress-store.js`: IndexedDB schema, migrations, atomic ratings, settings, and statistics.
- `src/services/backup-service.js`, `src/services/speech-service.js`: validated export/import/share and speech selection.
- `src/ui/library-view.js`, `src/ui/study-view.js`, `src/ui/wrong-view.js`, `src/ui/stats-view.js`, `src/ui/settings-view.js`: focused page renderers.
- `public/manifest.webmanifest`, `public/icons/*`: install metadata and iPhone-safe icons.
- `tests/*.test.js`: unit and integration tests.

### Task 1: Project Harness and Static Shell

**Files:**
- Create: `package.json`
- Create: `vite.config.js`
- Create: `index.html`
- Create: `src/main.js`
- Create: `src/styles.css`
- Test: `tests/smoke.test.js`

**Interfaces:**
- Produces: Vite `dev`, `build`, `test`, `test:run`, and `catalog` scripts; DOM root `#app`; bottom-nav route names `library`, `wrong`, `stats`, `settings`.

- [ ] **Step 1: Create package metadata and install dependencies**

Use scripts `dev: vite`, `catalog: node scripts/build-word-catalog.mjs`, `build: pnpm catalog && vite build`, `test: vitest`, and `test:run: vitest run`. Add runtime dependency `idb`; add development dependencies `vite`, `vitest`, `xlsx`, `fake-indexeddb`, and `vite-plugin-pwa` with pnpm so `pnpm-lock.yaml` records exact versions.

- [ ] **Step 2: Write the failing smoke test**

```js
import { describe, expect, it } from "vitest";
import { routes } from "../src/main.js";

describe("application routes", () => {
  it("exposes the four bottom navigation destinations", () => {
    expect(Object.keys(routes)).toEqual(["library", "wrong", "stats", "settings"]);
  });
});
```

- [ ] **Step 3: Run the test and verify failure**

Run: `pnpm test:run -- tests/smoke.test.js`
Expected: FAIL because `src/main.js` does not export `routes`.

- [ ] **Step 4: Implement the minimal shell**

Export a four-key `routes` object, render the active view into `#app`, and create a mobile-first shell with safe-area padding, 44px minimum targets, visible focus states, a neutral navy/teal palette, and reduced-motion handling.

- [ ] **Step 5: Verify and commit**

Run: `pnpm test:run -- tests/smoke.test.js && pnpm build`
Expected: PASS and a successful static `dist/` build.

Commit: `git add package.json pnpm-lock.yaml vite.config.js index.html src tests/smoke.test.js && git commit -m "feat: scaffold vocabulary PWA shell"`

### Task 2: Legacy Excel Catalog Builder

**Files:**
- Create: `scripts/build-word-catalog.mjs`
- Create: `tests/catalog-builder.test.js`
- Generate: `src/data/catalog.json`
- Generate: `src/data/catalog-report.json`

**Interfaces:**
- Produces: `naturalListCompare(a, b)`, `normalizeWord(text)`, `mergeRows(listRows)`, and `buildCatalog(rootDir)`.
- Produces catalog shape `{ version, generatedAt, lists: ListRecord[], words: Record<string, WordRecord> }` where `ListRecord={id,name,wordIds,sourceCount}` and `WordRecord={id,word,phonetic,definition,listIds}`.

- [ ] **Step 1: Write failing normalization and merge tests**

```js
import { describe, expect, it } from "vitest";
import { mergeRows, naturalListCompare, normalizeWord } from "../scripts/build-word-catalog.mjs";

describe("catalog builder", () => {
  it("sorts list names by numeric segments", () => {
    expect(["11.1", "3.3-10", "3.3-2", "3.2"].sort(naturalListCompare))
      .toEqual(["3.2", "3.3-2", "3.3-10", "11.1"]);
  });

  it("merges duplicate words and definitions across lists", () => {
    expect(normalizeWord("  Hotel  ")).toBe("hotel");
    const catalog = mergeRows([
      { listId: "3.2", order: 1, word: "Hotel", phonetic: "həʊˈtel", definition: "酒店" },
      { listId: "3.3-5", order: 7, word: "hotel", phonetic: "həʊˈtel", definition: "旅馆" },
    ]);
    expect(Object.values(catalog.words)[0]).toMatchObject({
      word: "Hotel", phonetic: "həʊˈtel", definition: "酒店；旅馆", listIds: ["3.2", "3.3-5"],
    });
  });
});
```

- [ ] **Step 2: Run tests and verify failure**

Run: `pnpm test:run -- tests/catalog-builder.test.js`
Expected: FAIL because the builder exports do not exist.

- [ ] **Step 3: Implement discovery, parsing, and validation**

Use `xlsx.readFile(path, { cellDates: false, dense: true })`. Locate the row containing `单词`, `音标`, and `释义`, map following non-empty rows, reject duplicate IDs or missing required values, and fail if discovered list count is not 49. Compute stable word IDs from normalized spelling using a deterministic UTF-8 hash. Keep all source workbooks read-only.

- [ ] **Step 4: Run unit tests and the real conversion**

Run: `pnpm test:run -- tests/catalog-builder.test.js && pnpm catalog`
Expected: PASS; report contains 49 successful lists, zero failures, per-list source counts, global unique count, duplicate count, and definition-merge count.

- [ ] **Step 5: Audit representative records**

Inspect `3.2` first/middle/last rows and at least one row from `3.3-5`, `5.3-12`, `8.8`, and `11.4` against the source data. Confirm `lists.length === 49`, every list has at least one word, and every `wordId` resolves.

- [ ] **Step 6: Commit**

Commit: `git add scripts tests/catalog-builder.test.js src/data && git commit -m "feat: convert 49 Excel files into shared word catalog"`

### Task 3: Scheduler and Session Queue

**Files:**
- Create: `src/domain/scheduler.js`
- Create: `src/domain/session-builder.js`
- Test: `tests/scheduler.test.js`
- Test: `tests/session-builder.test.js`

**Interfaces:**
- Produces: `rateProgress(progress, rating, now): ProgressRecord` and `isDue(progress, now): boolean`.
- Produces: `buildSession({ catalog, progressById, listId, newCount, now, rng }): string[]`; `listId=null` means all due words and no new words.

- [ ] **Step 1: Write failing scheduler tests**

```js
import { expect, it } from "vitest";
import { rateProgress } from "../src/domain/scheduler.js";

const now = new Date("2026-08-29T00:00:00.000Z").getTime();

it("moves a new known word to the five-minute stage", () => {
  const next = rateProgress(undefined, "known", now);
  expect(next).toMatchObject({ stage: 0, wrong: false, knownStreak: 0 });
  expect(next.nextReviewAt).toBe(now + 5 * 60_000);
});

it("resets forgotten words and marks them wrong", () => {
  const next = rateProgress({ stage: 7, wrong: false, knownStreak: 0 }, "forgot", now);
  expect(next).toMatchObject({ stage: 0, wrong: true, knownStreak: 0 });
});

it("removes a wrong word after three consecutive known ratings", () => {
  const next = rateProgress({ stage: 2, wrong: true, knownStreak: 2 }, "known", now);
  expect(next).toMatchObject({ stage: 3, wrong: false, knownStreak: 0 });
});
```

- [ ] **Step 2: Run and verify failure**

Run: `pnpm test:run -- tests/scheduler.test.js tests/session-builder.test.js`
Expected: FAIL because scheduler and queue functions do not exist.

- [ ] **Step 3: Implement pure scheduling and queue rules**

Store interval milliseconds in one exported frozen array. Sort due wrong words before other due words, deduplicate global word IDs, then append at most `newCount` unlearned words from the selected list. Clamp new count to a non-negative integer and use injected `rng` for deterministic test shuffling.

- [ ] **Step 4: Verify edge cases**

Run: `pnpm test:run -- tests/scheduler.test.js tests/session-builder.test.js`
Expected: PASS for stages -1, 0, 9, fuzzy retreat, forgot reset, three-known removal, due priority, list scoping, and global deduplication.

- [ ] **Step 5: Commit**

Commit: `git add src/domain tests/scheduler.test.js tests/session-builder.test.js && git commit -m "feat: add review scheduler and session queues"`

### Task 4: IndexedDB Progress and Atomic Statistics

**Files:**
- Create: `src/data/progress-store.js`
- Test: `tests/progress-store.test.js`

**Interfaces:**
- Produces: `createProgressStore({ dbName, indexedDB })` with `init()`, `getAllProgress()`, `rate(wordId,rating,now)`, `getSettings()`, `saveSettings(patch)`, `getDailyStats()`, `replaceFromBackup(data)`, and `clearAll()`.

- [ ] **Step 1: Write failing persistence tests**

```js
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { createProgressStore } from "../src/data/progress-store.js";

it("atomically saves a rating and one daily event", async () => {
  const store = createProgressStore({ dbName: `test-${crypto.randomUUID()}`, indexedDB });
  await store.init();
  await store.rate("w-hotel", "known", Date.UTC(2026, 7, 29));
  expect((await store.getAllProgress())["w-hotel"].stage).toBe(0);
  expect((await store.getDailyStats())["2026-08-29"].ratings).toBe(1);
});
```

- [ ] **Step 2: Run and verify failure**

Run: `pnpm test:run -- tests/progress-store.test.js`
Expected: FAIL because the store does not exist.

- [ ] **Step 3: Implement versioned stores and transactions**

Create IndexedDB object stores `progress`, `settings`, `dailyStats`, and `meta`. Update progress and the device-local calendar-day statistics key derived from `new Date(now)` in one readwrite transaction. Treat initialization failure as an error, never as empty progress.

- [ ] **Step 4: Verify reopen, duplicate submission protection, and clearing**

Run: `pnpm test:run -- tests/progress-store.test.js`
Expected: PASS for persistence across store instances, one rating event per call, settings merge, replacement rollback on validation failure, and confirmed clearing.

- [ ] **Step 5: Commit**

Commit: `git add src/data/progress-store.js tests/progress-store.test.js && git commit -m "feat: persist progress and statistics in IndexedDB"`

### Task 5: Library Dashboard and Study Cards

**Files:**
- Create: `src/ui/library-view.js`
- Create: `src/ui/study-view.js`
- Create: `src/services/speech-service.js`
- Modify: `src/main.js`
- Modify: `src/styles.css`
- Test: `tests/library-view.test.js`
- Test: `tests/study-view.test.js`

**Interfaces:**
- Consumes: catalog, `buildSession`, and progress store.
- Produces: `createSpeechService(speechSynthesis)` with the callable surface `{ speak(word, options), stop() }` used by the study view.
- Produces: `renderLibrary(container, state, actions)` and `renderStudy(container, session, actions)`.

- [ ] **Step 1: Write failing view-model tests**

Test that 49 list cards are naturally ordered, each summary derives total/learned/due/completion values, global due counts duplicate words once, the card front omits word/phonetic/definition, and rating buttons appear only after reveal.

- [ ] **Step 2: Run and verify failure**

Run: `pnpm test:run -- tests/library-view.test.js tests/study-view.test.js`
Expected: FAIL because renderers do not exist.

- [ ] **Step 3: Implement library navigation and list summaries**

Render the global due card first, then 49 list cards. List detail validates the selected new-word count, shows the projected task total, and starts a list-scoped session. Empty or completed lists show explicit states.

- [ ] **Step 4: Implement the card interaction**

Implement the initial speech adapter with `speak()` and `stop()`. Auto-play on entry when enabled, expose replay, reveal on card tap, show merged word/phonetic/definition after reveal, disable rating buttons while saving, persist immediately, then advance. On exit, retain completed work and leave uncompleted due items untouched.

- [ ] **Step 5: Verify mobile behavior and commit**

Run: `pnpm test:run -- tests/library-view.test.js tests/study-view.test.js && pnpm build`
Expected: PASS and no build errors.

Commit: `git add src tests/library-view.test.js tests/study-view.test.js && git commit -m "feat: add multi-list dashboard and study cards"`

### Task 6: Wrong Words, Statistics, and Speech

**Files:**
- Create: `src/ui/wrong-view.js`
- Create: `src/ui/stats-view.js`
- Modify: `src/services/speech-service.js`
- Modify: `src/main.js`
- Test: `tests/speech-service.test.js`
- Test: `tests/view-models.test.js`

**Interfaces:**
- Produces: `createSpeechService(speechSynthesis)` with `loadVoices()`, `speak(text,{rate})`, `stop()`, and `getStatus()`.
- Produces wrong-word rows with source `listIds`, due time, and manual removal; stats with totals, stages, list completion, and seven-day activity.

- [ ] **Step 1: Write failing service and view-model tests**

Verify `en-GB` voice preference, English fallback, non-blocking unavailable status, source-list labels on wrong words, unique global wrong count, stage totals, and seven-day zero filling.

- [ ] **Step 2: Run and verify failure**

Run: `pnpm test:run -- tests/speech-service.test.js tests/view-models.test.js`
Expected: FAIL because the service and view models do not exist.

- [ ] **Step 3: Implement speech and secondary views**

Stop previous utterances before speaking, wait for `voiceschanged` without blocking the UI, and surface fallback status. Implement due-only wrong-word practice, manual removal without deleting history, list-source chips, cumulative metrics, stage distribution, list completion, and seven-day activity.

- [ ] **Step 4: Verify and commit**

Run: `pnpm test:run -- tests/speech-service.test.js tests/view-models.test.js && pnpm build`
Expected: PASS.

Commit: `git add src tests/speech-service.test.js tests/view-models.test.js && git commit -m "feat: add wrong words stats and British speech"`

### Task 7: Backup, Restore, Settings, and Destructive Confirmations

**Files:**
- Create: `src/services/backup-service.js`
- Create: `src/ui/settings-view.js`
- Modify: `src/main.js`
- Test: `tests/backup-service.test.js`

**Interfaces:**
- Produces: `createBackup(snapshot, catalogMeta, now)`, `validateBackup(value, catalog)`, `shareBackup(file, navigator)`, and `restoreBackup(store, validated)`.

- [ ] **Step 1: Write failing backup tests**

```js
import { expect, it } from "vitest";
import { createBackup, validateBackup } from "../src/services/backup-service.js";

it("round-trips versioned global progress and list metadata", () => {
  const backup = createBackup({ progress: { hotel: { stage: 3 } }, settings: {}, dailyStats: {} },
    { catalogVersion: "v1", listIds: ["3.2", "3.3-5"] }, Date.UTC(2026, 7, 29));
  expect(validateBackup(backup, { version: "v1", words: { hotel: {} } }).matchedWordCount).toBe(1);
});
```

- [ ] **Step 2: Run and verify failure**

Run: `pnpm test:run -- tests/backup-service.test.js`
Expected: FAIL because backup functions do not exist.

- [ ] **Step 3: Implement validation, share fallback, and restore preview**

Reject invalid stages, timestamps, duplicate IDs, missing sections, and unsupported format versions. Report matched, missing, and new catalog words before confirmation. Use `navigator.canShare({files})` when available; otherwise trigger a JSON download suitable for Files or later Baidu Netdisk upload.

- [ ] **Step 4: Implement settings and confirmations**

Add speech rate, autoplay, export, import, and clear-progress controls. Require explicit second confirmation for restore replacement and clear; keep a session rollback snapshot until restore succeeds. Show a non-blocking backup reminder after each seventh completed session.

- [ ] **Step 5: Verify and commit**

Run: `pnpm test:run -- tests/backup-service.test.js tests/progress-store.test.js && pnpm build`
Expected: PASS.

Commit: `git add src tests/backup-service.test.js && git commit -m "feat: add portable backups and settings"`

### Task 8: Installability, Offline Cache, and Final Verification

**Files:**
- Modify: `vite.config.js`
- Create: `public/manifest.webmanifest`
- Create: `public/icons/icon.svg`
- Generate: `public/icons/icon-192.png`
- Generate: `public/icons/icon-512.png`
- Create: `docs/iphone-usage.md`
- Test: `tests/catalog-integrity.test.js`

**Interfaces:**
- Produces: installable standalone PWA and user instructions for home-screen install, Baidu Netdisk export, and phone-to-phone restore.

- [ ] **Step 1: Write the failing production integrity test**

```js
import { expect, it } from "vitest";
import catalog from "../src/data/catalog.json";

it("ships all validated lists with resolvable words", () => {
  expect(catalog.lists).toHaveLength(49);
  for (const list of catalog.lists) {
    expect(list.wordIds.length).toBeGreaterThan(0);
    expect(list.wordIds.every((id) => catalog.words[id])).toBe(true);
  }
});
```

- [ ] **Step 2: Configure PWA metadata and cache policy**

Set `display: standalone`, `lang: zh-CN`, portrait-first theme colors, 192/512 icons, and an app-shell precache that includes generated catalog assets. Do not cache or store user progress in the Service Worker.

- [ ] **Step 3: Run complete automated verification**

Run: `pnpm catalog && pnpm test:run && pnpm build`
Expected: 49-list conversion passes, all tests pass, and `dist/` builds without warnings that affect installability.

- [ ] **Step 4: Run browser and mobile visual verification**

Serve `dist/` locally, inspect common iPhone portrait widths, and exercise: all-list navigation, list-scoped new words, global due deduplication, audio fallback, reveal/rate, exit/resume, wrong-word removal, statistics, backup export/import, reload persistence, and offline reload. Fix clipping, safe-area, contrast, focus, or reduced-motion defects.

- [ ] **Step 5: Verify update safety**

Populate progress, build a new app version, reload through the updated Service Worker, and confirm IndexedDB progress remains unchanged.

- [ ] **Step 6: Write user instructions and commit**

Document Safari “添加到主屏幕”, enabling audio, exporting through the share sheet to Baidu Netdisk or Files, and importing on a replacement phone.

Commit: `git add vite.config.js public docs/iphone-usage.md tests/catalog-integrity.test.js && git commit -m "feat: make vocabulary app installable and offline"`

### Task 9: Public HTTPS Deployment

**Files:**
- Create: `.openai/hosting.json`

**Interfaces:**
- Consumes: verified `dist/`.
- Produces: a public HTTPS URL that serves the PWA with correct root-relative assets and Service Worker scope.

- [ ] **Step 1: Perform the final local gate**

Run: `pnpm catalog && pnpm test:run && pnpm build`
Expected: all commands exit 0 and the catalog report shows 49 successful lists and zero failures.

- [ ] **Step 2: Publish the static build**

Use the workspace Sites hosting workflow with `dist/` as the static output directory. Configure SPA fallback only if client routing requires it; keep the Service Worker at application scope.

- [ ] **Step 3: Verify the production URL**

Open the HTTPS URL in a clean browser context. Confirm manifest, icons, Service Worker registration, 49 lists, catalog fetch, offline reload, and no console errors. Test that user progress is local to the production origin.

- [ ] **Step 4: Commit hosting configuration**

Commit: `git add .openai/hosting.json && git commit -m "chore: configure public PWA hosting"`
