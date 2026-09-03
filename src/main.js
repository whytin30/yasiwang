import "./styles.css";
import catalog from "./data/catalog.json";
import audioManifest from "./data/audio-manifest.json";
import { createFlagMutationController } from "./controllers/flag-mutation-controller.js";
import { createStudyTerminalController } from "./controllers/study-mutation-controller.js";
import { createProgressStore } from "./data/progress-store.js";
import { createAudioCacheStore } from "./data/audio-cache-store.js";
import { buildSession } from "./domain/session-builder.js";
import { createBackup, restoreBackup, shareBackup, validateBackup } from "./services/backup-service.js";
import { createSpeechService } from "./services/speech-service.js";
import { createAudioService } from "./services/audio-service.js";
import { clearAudioCache, reconcileAudioCache } from "./services/audio-cache-service.js";
import { renderLibrary } from "./ui/library-view.js";
import { createPageNotifier } from "./ui/notification.js";
import { renderSettings } from "./ui/settings-view.js";
import { renderAttributions } from "./ui/attribution-view.js";
import { renderStats } from "./ui/stats-view.js";
import { renderStudy } from "./ui/study-view.js";
import { buildMasteredRows, buildStarredRows } from "./ui/view-models.js";
import { renderWordCollection } from "./ui/word-collection-view.js";
import { renderWrong } from "./ui/wrong-view.js";

export { createFlagMutationController, createPageNotifier, createStudyTerminalController };

export const routes = {
  library: { label: "词库", icon: "▦" },
  wrong: { label: "错题", icon: "◇" },
  stats: { label: "统计", icon: "↗" },
  settings: { label: "设置", icon: "⚙" },
};

export function renderShell(root) {
  root.innerHTML = `<section class="app-shell"><header class="topbar"><p class="eyebrow">IELTS · LISTEN & RECALL</p><h1>听见单词</h1></header><section class="page" id="page"><p class="loading">正在准备词库…</p></section><div class="app-notice" data-notice role="status" aria-live="polite" hidden></div><nav class="bottom-nav" aria-label="主导航">${Object.entries(routes).map(([key, route], index) => `<button type="button" data-route="${key}" class="nav-item${index === 0 ? " active" : ""}"><span aria-hidden="true">${route.icon}</span><span>${route.label}</span></button>`).join("")}</nav></section>`;
}

export async function bootstrap(root, {
  catalog: catalogData = catalog,
  store = createProgressStore(),
  speech = createSpeechService(),
  audio = createAudioService({ manifest: audioManifest, fallbackSpeech: speech }),
  audioCacheStore = createAudioCacheStore(),
  dialogs = globalThis.window,
  notify: suppliedNotify,
} = {}) {
  renderShell(root);
  const shell = root.querySelector(".app-shell");
  const page = root.querySelector("#page");
  const title = root.querySelector("h1");
  const notify = suppliedNotify ?? createPageNotifier(root);
  let progress = {};
  let wordFlags = {};
  let settings = {};
  let dailyStats = {};
  let currentRoute = "library";
  let selectedListId = null;
  let librarySubview = null;
  let collectionQuery = "";
  let settingsSubview = null;
  let study = null;
  const flagMutations = createFlagMutationController({
    persistence: store,
    applySavedFlags(wordId, flags) {
      wordFlags = { ...wordFlags, [wordId]: flags };
    },
    notify,
  });
  const terminalStudy = createStudyTerminalController({
    container: page,
    getCurrentToken() {
      return study?.cardToken;
    },
    async rateWord(wordId, rating) {
      progress[wordId] = await store.rate(wordId, rating);
    },
    flagMutations,
    advanceStudy,
    rerenderStudy(token) {
      if (study?.cardToken === token) showStudy(false);
    },
    notify,
  });

  try {
    await store.init();
    [progress, wordFlags, settings, dailyStats] = await Promise.all([
      store.getAllProgress(),
      store.getAllWordFlags(),
      store.getSettings(),
      store.getDailyStats(),
    ]);
  } catch (error) {
    page.innerHTML = `<section class="error-state"><h2>无法打开本地学习记录</h2><p>${error.message}</p><button class="secondary-button" onclick="location.reload()">重新加载</button></section>`;
    return;
  }

  function updateNavigation() {
    root.querySelectorAll("[data-route]").forEach((button) => button.classList.toggle("active", button.dataset.route === currentRoute));
  }

  function setRoute(route) {
    speech.stop();
    audio.stop();
    const returningFromStudy = study !== null;
    study = null;
    currentRoute = route;
    if (route !== "library" || !returningFromStudy) {
      selectedListId = null;
      librarySubview = null;
      collectionQuery = "";
    }
    shell.classList.remove("study-mode");
    title.textContent = routes[route].label;
    updateNavigation();
    renderCurrentRoute();
  }

  async function renderCurrentRoute() {
    if (currentRoute === "library") {
      if (librarySubview) {
        const mode = librarySubview;
        const collection = mode === "starred"
          ? buildStarredRows(catalogData, progress, wordFlags)
          : { rows: buildMasteredRows(catalogData, progress, wordFlags, collectionQuery), practiceIds: [] };
        title.textContent = mode === "starred" ? "我的收藏" : "已掌握";
        renderWordCollection(page, { mode, ...collection, query: collectionQuery }, {
          practice(ids) { beginStudy(ids); },
          async toggleStar(id, control) {
            const result = await flagMutations.star(id, wordFlags[id]?.starred !== true, control);
            if (result.ok && currentRoute === "library" && librarySubview === mode) renderCurrentRoute();
          },
          async restore(id, control) {
            const result = await flagMutations.restore(id, control);
            if (result.ok && currentRoute === "library" && librarySubview === mode) renderCurrentRoute();
          },
          search(query) { collectionQuery = query; renderCurrentRoute(); },
        });
        return;
      }
      title.textContent = selectedListId ? selectedListId : "听见单词";
      renderLibrary(page, { catalog: catalogData, progress, wordFlags, selectedListId }, {
        openList(id) { selectedListId = id; librarySubview = null; renderCurrentRoute(); },
        closeList() { selectedListId = null; renderCurrentRoute(); },
        openStarred() { selectedListId = null; librarySubview = "starred"; collectionQuery = ""; renderCurrentRoute(); },
        openMastered() { selectedListId = null; librarySubview = "mastered"; collectionQuery = ""; renderCurrentRoute(); },
        startList(id, newCount) { beginStudy(buildSession({ catalog: catalogData, progressById: progress, wordFlagsById: wordFlags, listId: id, newCount })); },
        startGlobal() { beginStudy(buildSession({ catalog: catalogData, progressById: progress, wordFlagsById: wordFlags, listId: null })); },
      });
    } else if (currentRoute === "wrong") {
      renderWrong(page, { catalog: catalogData, progress, wordFlags }, {
        practice(ids) { beginStudy(ids); },
        async remove(id) { await store.removeWrong(id); progress = await store.getAllProgress(); renderCurrentRoute(); },
      });
    } else if (currentRoute === "stats") {
      renderStats(page, { catalog: catalogData, progress, dailyStats });
    } else {
      if (settingsSubview === "attributions") {
        title.textContent = "发音来源与许可证";
        renderAttributions(page, { entries: audioManifest.entries, query: collectionQuery }, {
          back() { settingsSubview = null; collectionQuery = ""; renderCurrentRoute(); },
          search(query) { collectionQuery = query; renderCurrentRoute(); },
        });
        return;
      }
      speech.loadVoices();
      const audioCacheStats = await reconcileAudioCache(globalThis.caches, audioCacheStore);
      renderSettings(page, settings, {
        async save(patch) { settings = await store.saveSettings(patch); renderCurrentRoute(); },
        previewVoice(voiceId) { speech.speak("vocabulary", { rate: settings.speechRate, voiceId }); },
        async clearAudioCache() { if (!dialogs.confirm("清理已缓存的词典发音？学习记录不会删除。")) return; await clearAudioCache(globalThis.caches, audioCacheStore); renderCurrentRoute(); },
        openAttributions() { settingsSubview = "attributions"; collectionQuery = ""; renderCurrentRoute(); },
        async exportBackup() {
          const snapshot = { progress, wordFlags, settings, dailyStats, meta: await store.getMeta() };
          await shareBackup(createBackup(snapshot, { catalogVersion: catalogData.version, listIds: catalogData.lists.map((list) => list.id) }));
        },
        async importBackup(file) {
          try {
            const result = validateBackup(JSON.parse(await file.text()), catalogData);
            if (!dialogs.confirm(`可恢复 ${result.matchedWordCount} 个单词；${result.missingWordCount} 个无法匹配。是否覆盖当前进度？`)) return;
            await restoreBackup(store, result);
            [progress, wordFlags, settings, dailyStats] = await Promise.all([
              store.getAllProgress(),
              store.getAllWordFlags(),
              store.getSettings(),
              store.getDailyStats(),
            ]);
            dialogs.alert("备份恢复成功");
            renderCurrentRoute();
          } catch (error) { dialogs.alert(`无法导入：${error.message}`); }
        },
        async clear() {
          if (!dialogs.confirm("确定要清空全部学习进度吗？")) return;
          if (!dialogs.confirm("此操作无法撤销。再次确认清空？")) return;
          await store.clearAll();
          [progress, wordFlags, settings, dailyStats] = await Promise.all([
            store.getAllProgress(),
            store.getAllWordFlags(),
            store.getSettings(),
            store.getDailyStats(),
          ]);
          renderCurrentRoute();
        },
      }, speech.getVoices(), audioCacheStats);
    }
  }

  function beginStudy(ids) {
    if (!ids.length) { dialogs.alert("当前没有需要学习的单词"); return; }
    const sessionToken = {};
    study = {
      ids: [...new Set(ids)],
      index: 0,
      revealed: false,
      sessionToken,
      cardToken: { sessionToken, index: 0 },
    };
    shell.classList.add("study-mode");
    showStudy(true);
  }

  async function advanceStudy(originToken) {
    const session = study;
    if (!session || session.cardToken !== originToken) return false;
    const nextIndex = session.index + 1;
    if (nextIndex >= session.ids.length) {
      const meta = await store.getMeta();
      if (study !== session || session.cardToken !== originToken) return false;
      await store.saveMeta({ completedSessions: (meta.completedSessions ?? 0) + 1 });
      if (study !== session || session.cardToken !== originToken) return false;
      dailyStats = await store.getDailyStats();
      if (study !== session || session.cardToken !== originToken) return false;
      dialogs.alert("本次学习完成");
      setRoute("library");
      return true;
    }
    session.index = nextIndex;
    session.revealed = false;
    session.cardToken = { sessionToken: session.sessionToken, index: nextIndex };
    showStudy(settings.autoplay);
    return true;
  }

  function showStudy(shouldSpeak = false) {
    const session = study;
    if (!session) return;
    const cardToken = session.cardToken;
    const wordId = session.ids[session.index];
    const word = { ...catalogData.words[wordId], ...wordFlags[wordId] };
    renderStudy(page, { word, revealed: session.revealed, index: session.index, total: session.ids.length }, {
      exit() { if (study?.cardToken === cardToken) setRoute(currentRoute); },
      replay() { audio.play(word, { rate: settings.speechRate, voiceId: settings.voiceId }); },
      reveal() {
        if (study?.cardToken !== cardToken) return;
        study.revealed = true;
        showStudy(false);
      },
      toggleStar(id, control) {
        return terminalStudy.star(cardToken, id, word.starred !== true, control);
      },
      exclude(id, control) {
        return terminalStudy.exclude(cardToken, id, control);
      },
      rate(rating) {
        return terminalStudy.rate(cardToken, word.id, rating);
      },
    });
    terminalStudy.afterRender(cardToken);
    if (shouldSpeak && settings.autoplay) audio.play(word, { rate: settings.speechRate, voiceId: settings.voiceId });
  }

  root.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => setRoute(button.dataset.route)));
  speech.onVoicesChanged(() => { if (currentRoute === "settings" && !study) renderCurrentRoute(); });
  renderCurrentRoute();
}

if (typeof document !== "undefined") {
  const root = document.querySelector("#app");
  if (root) bootstrap(root);
}
