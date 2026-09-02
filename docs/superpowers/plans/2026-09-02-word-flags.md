# Word Flags Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add reversible starred and mastered flags without changing the existing Ebbinghaus intervals for active words.

**Architecture:** Store flags in a new IndexedDB `wordFlags` store so starring an unseen word does not make it look learned. Pass flags explicitly into session and view-model builders, add Starred and Mastered library subviews, and version backups while retaining version-1 import compatibility.

**Tech Stack:** Vanilla JavaScript, IndexedDB via `idb`, Vitest, HTML/CSS, Vite PWA

**Spec:** `docs/superpowers/specs/2026-09-02-dictionary-audio-and-word-flags-design.md`

## Global Constraints

- A star is a binary collection flag, never a 1–3 importance rating.
- Starred status must not change review ordering or intervals.
- Mastered words are excluded from new, due, wrong, global, and starred-practice queues.
- Restoring a mastered word preserves its original progress and can make it immediately due.
- Existing IndexedDB data and format-version-1 backups must remain readable.
- Flags are backed up; cached audio is not.

---

### Task 1: Persist Independent Word Flags

**Files:**
- Modify: `src/data/progress-store.js`
- Modify: `tests/progress-store.test.js`

**Interfaces:**
- Produces: `getAllWordFlags(): Promise<Record<string, WordFlags>>`
- Produces: `setStarred(wordId: string, starred: boolean): Promise<WordFlags>`
- Produces: `setExcluded(wordId: string, excluded: boolean, now?: number): Promise<WordFlags>`
- Produces: `WordFlags = { starred: boolean, excluded: boolean, excludedAt: number|null }`

- [ ] **Step 1: Write failing persistence and migration tests**

Add tests that initialize a fresh store, star an unseen word, exclude it at timestamp `1234`, restore it, and assert that `getAllProgress()` remains empty while `getAllWordFlags()` changes. Extend replace/clear coverage so `wordFlags` is restored and cleared.

```js
await store.setStarred("w-new", true);
await store.setExcluded("w-new", true, 1234);
expect(await store.getAllProgress()).toEqual({});
expect((await store.getAllWordFlags())["w-new"]).toEqual({
  starred: true, excluded: true, excludedAt: 1234,
});
await store.setExcluded("w-new", false, 9999);
expect((await store.getAllWordFlags())["w-new"]).toEqual({
  starred: true, excluded: false, excludedAt: null,
});
```

- [ ] **Step 2: Run the focused tests and verify failure**

Run: `pnpm vitest run tests/progress-store.test.js`

Expected: FAIL because the word-flag methods and store do not exist.

- [ ] **Step 3: Upgrade IndexedDB and implement flag methods**

Bump the database version from `1` to `2`, create `wordFlags` in `upgrade`, include it in `replaceFromBackup` and `clearAll`, and merge defaults before every write.

```js
const DEFAULT_FLAGS = Object.freeze({ starred: false, excluded: false, excludedAt: null });

async function updateFlags(database, wordId, patch) {
  const current = { ...DEFAULT_FLAGS, ...await database.get("wordFlags", wordId) };
  const next = { ...current, ...patch };
  await database.put("wordFlags", next, wordId);
  return next;
}
```

Do not create a `progress` record from either flag method.

- [ ] **Step 4: Run the focused tests and verify success**

Run: `pnpm vitest run tests/progress-store.test.js`

Expected: all progress-store tests PASS.

- [ ] **Step 5: Commit the store change**

```bash
git add src/data/progress-store.js tests/progress-store.test.js
git commit -m "feat: persist starred and mastered word flags"
```

---

### Task 2: Filter Sessions and Build Collection Models

**Files:**
- Modify: `src/domain/session-builder.js`
- Modify: `src/ui/view-models.js`
- Modify: `tests/session-builder.test.js`
- Modify: `tests/view-models.test.js`

**Interfaces:**
- Consumes: `wordFlagsById: Record<string, WordFlags>`
- Modifies: `buildSession({ catalog, progressById, wordFlagsById = {}, listId, newCount, now, rng })`
- Produces: `buildStarredRows(catalog, progressById, wordFlagsById, now)`
- Produces: `buildMasteredRows(catalog, progressById, wordFlagsById, query = "")`
- Modifies: `summarizeLists(catalog, progressById, wordFlagsById = {}, now)`
- Modifies: `buildWrongRows(catalog, progressById, wordFlagsById = {}, now)`

- [ ] **Step 1: Write failing queue-filter tests**

Mark one due word, one wrong word, and one new word as excluded. Assert none appears in list or global sessions. Mark a different word starred and assert ordinary ordering is unchanged.

```js
const wordFlagsById = {
  "due-wrong": { starred: false, excluded: true },
  "new-b": { starred: false, excluded: true },
  "due-normal": { starred: true, excluded: false },
};
expect(buildSession({ catalog, progressById, wordFlagsById, listId: "3.2", newCount: 2, now, rng: () => 0.5 }))
  .toEqual(["due-normal", "new-a"]);
```

Add view-model tests proving mastered words are excluded from due/wrong counts, starred rows retain a mastered status, starred practice IDs contain only active rows, and mastered search matches English or Chinese text.

- [ ] **Step 2: Run focused tests and verify failure**

Run: `pnpm vitest run tests/session-builder.test.js tests/view-models.test.js`

Expected: FAIL because builders do not consume flags or expose collection models.

- [ ] **Step 3: Implement one active-word predicate and reuse it**

```js
export function isActiveWord(wordId, wordFlagsById = {}) {
  return wordFlagsById[wordId]?.excluded !== true;
}
```

Filter `scopeIds` through this predicate before calculating due and new IDs. Use the same rule in list summaries and wrong rows. Collection rows must expose `{ id, word, definition, phonetic, starred, excluded, due }`; starred rows include excluded entries, while their exported `practiceIds` include active entries only.

- [ ] **Step 4: Run focused tests and verify success**

Run: `pnpm vitest run tests/session-builder.test.js tests/view-models.test.js`

Expected: all focused tests PASS.

- [ ] **Step 5: Commit domain behavior**

```bash
git add src/domain/session-builder.js src/ui/view-models.js tests/session-builder.test.js tests/view-models.test.js
git commit -m "feat: filter mastered words from review queues"
```

---

### Task 3: Version Backups with Flags

**Files:**
- Modify: `src/services/backup-service.js`
- Modify: `tests/backup-service.test.js`

**Interfaces:**
- Consumes: `snapshot.wordFlags`
- Produces: format-version-2 backup with `wordFlags`
- Preserves: import support for format version `1`

- [ ] **Step 1: Write failing version-compatibility tests**

Assert a version-2 round trip preserves flags, invalid boolean/timestamp fields are rejected, unknown word IDs contribute to missing counts, and a valid hand-written version-1 backup validates with `wordFlags: {}`.

```js
const oldBackup = {
  formatVersion: 1,
  catalogVersion: "v1",
  listIds: [],
  exportedAt: new Date(0).toISOString(),
  progress: {}, settings: {}, dailyStats: {}, meta: {},
};
expect(validateBackup(oldBackup, catalog).data.wordFlags).toEqual({});
```

- [ ] **Step 2: Run the focused tests and verify failure**

Run: `pnpm vitest run tests/backup-service.test.js`

Expected: FAIL because backups are still version 1 and omit flags.

- [ ] **Step 3: Implement format version 2 and normalized validation**

Set `FORMAT_VERSION = 2`. Accept versions 1 and 2, clone the input into normalized data, add empty flags for version 1, validate each flag record, and include flag-only IDs in match statistics. Pass `wordFlags` into `replaceFromBackup`.

- [ ] **Step 4: Run the focused tests and verify success**

Run: `pnpm vitest run tests/backup-service.test.js`

Expected: all backup tests PASS.

- [ ] **Step 5: Commit backup compatibility**

```bash
git add src/services/backup-service.js tests/backup-service.test.js
git commit -m "feat: include word flags in portable backups"
```

---

### Task 4: Add Study and Collection Interfaces

**Files:**
- Create: `src/ui/word-collection-view.js`
- Create: `tests/word-collection-view.test.js`
- Modify: `src/ui/study-view.js`
- Modify: `src/ui/library-view.js`
- Modify: `tests/study-view.test.js`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `renderStudy(..., { toggleStar, exclude, ... })`
- Produces: `renderWordCollection(container, { mode, rows, practiceIds, query }, actions)`
- Modifies: `renderLibrary(..., actions.openStarred, actions.openMastered)`

- [ ] **Step 1: Write failing study-card tests**

Render a revealed starred word and assert `data-star`, the filled star label, and `data-exclude` appear. Render the hidden side and assert these controls are absent. Extend the fake container so registered click handlers can be invoked and prove callbacks receive the current word ID.

- [ ] **Step 2: Write failing collection-view tests**

Assert the starred mode renders active and mastered badges but practices only `practiceIds`; assert mastered mode renders a search input, restore buttons, and star toggles; assert both modes render useful empty states.

- [ ] **Step 3: Run UI tests and verify failure**

Run: `pnpm vitest run tests/study-view.test.js tests/word-collection-view.test.js`

Expected: FAIL because controls and the collection view do not exist.

- [ ] **Step 4: Implement accessible controls and focused styles**

Use buttons with `aria-pressed` for star state and explicit Chinese labels. Keep the replay button below the card. Put the mastered action below the rating grid as a secondary/destructive-looking action, not beside the three ratings. Add library quick-entry cards above the 49-list grid without adding bottom navigation items.

- [ ] **Step 5: Run UI tests and verify success**

Run: `pnpm vitest run tests/study-view.test.js tests/word-collection-view.test.js`

Expected: all focused UI tests PASS.

- [ ] **Step 6: Commit the views**

```bash
git add src/ui/study-view.js src/ui/library-view.js src/ui/word-collection-view.js src/styles.css tests/study-view.test.js tests/word-collection-view.test.js
git commit -m "feat: add starred and mastered word interfaces"
```

---

### Task 5: Integrate Flags into the Application Flow

**Files:**
- Modify: `src/main.js`
- Modify: `tests/smoke.test.js`
- Modify: `tests/pages-deployment.test.js`

**Interfaces:**
- Consumes: all store, builder, and view interfaces from Tasks 1–4
- Maintains: `wordFlags` application state beside `progress`

- [ ] **Step 1: Write a failing source-level integration assertion**

Extend smoke coverage to assert `main.js` loads flags during bootstrap, passes them to every automatic session builder, includes them in backups, and supplies toggle/exclude/restore actions to views.

- [ ] **Step 2: Run integration tests and verify failure**

Run: `pnpm vitest run tests/smoke.test.js tests/pages-deployment.test.js`

Expected: FAIL because `main.js` is not wired to word flags.

- [ ] **Step 3: Wire state, subviews, and current-session behavior**

Load `wordFlags` alongside progress/settings/stats. Add library subview state for `starred` and `mastered`; reset it consistently when leaving the library. After toggling or restoring, refresh flags and rerender. When excluding the current study word, save the flag, increment the study index without rating, and use the existing session-completion path when it was the final card.

Export `{ progress, wordFlags, settings, dailyStats, meta }`. After restore and clear, reload flags with the other state.

- [ ] **Step 4: Run the full suite and production builds**

Run: `pnpm test:run`

Run: `pnpm build:pwa`

Run: `pnpm build:pages`

Expected: all tests PASS and both builds exit 0.

- [ ] **Step 5: Commit integrated word flags**

```bash
git add src/main.js tests/smoke.test.js tests/pages-deployment.test.js
git commit -m "feat: integrate starred and mastered study flows"
```

