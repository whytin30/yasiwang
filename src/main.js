import "./styles.css";
import catalog from "./data/catalog.json";
import { createProgressStore } from "./data/progress-store.js";
import { buildSession } from "./domain/session-builder.js";
import { createBackup, restoreBackup, shareBackup, validateBackup } from "./services/backup-service.js";
import { createSpeechService } from "./services/speech-service.js";
import { renderLibrary } from "./ui/library-view.js";
import { renderSettings } from "./ui/settings-view.js";
import { renderStats } from "./ui/stats-view.js";
import { renderStudy } from "./ui/study-view.js";
import { buildMasteredRows, buildStarredRows } from "./ui/view-models.js";
import { renderWordCollection } from "./ui/word-collection-view.js";
import { renderWrong } from "./ui/wrong-view.js";

export function createStudyTerminalController({
  container,
  rateWord,
  excludeWord,
  refreshWordFlags,
  advanceStudy,
  onError = () => {},
}) {
  let inFlight = false;

  function setControlsDisabled(disabled) {
    container.querySelectorAll("[data-rating], [data-exclude]").forEach((control) => {
      control.disabled = disabled;
    });
  }

  async function run(action) {
    if (inFlight) return false;
    inFlight = true;
    setControlsDisabled(true);
    try {
      await action();
      return true;
    } catch (error) {
      inFlight = false;
      setControlsDisabled(false);
      onError(error);
      return false;
    }
  }

  return {
    rate(wordId, rating) {
      return run(async () => {
        await rateWord(wordId, rating);
        await advanceStudy();
      });
    },
    exclude(wordId) {
      return run(async () => {
        await excludeWord(wordId);
        await refreshWordFlags();
        await advanceStudy();
      });
    },
    resetAfterRender() {
      inFlight = false;
    },
  };
}

export const routes = {
  library: { label: "词库", icon: "▦" },
  wrong: { label: "错题", icon: "◇" },
  stats: { label: "统计", icon: "↗" },
  settings: { label: "设置", icon: "⚙" },
};

export function renderShell(root) {
  root.innerHTML = `<section class="app-shell"><header class="topbar"><p class="eyebrow">IELTS · LISTEN & RECALL</p><h1>听见单词</h1></header><section class="page" id="page"><p class="loading">正在准备词库…</p></section><nav class="bottom-nav" aria-label="主导航">${Object.entries(routes).map(([key, route], index) => `<button type="button" data-route="${key}" class="nav-item${index === 0 ? " active" : ""}"><span aria-hidden="true">${route.icon}</span><span>${route.label}</span></button>`).join("")}</nav></section>`;
}

async function bootstrap(root) {
  renderShell(root);
  const shell = root.querySelector(".app-shell");
  const page = root.querySelector("#page");
  const title = root.querySelector("h1");
  const store = createProgressStore();
  const speech = createSpeechService();
  let progress = {};
  let wordFlags = {};
  let settings = {};
  let dailyStats = {};
  let currentRoute = "library";
  let selectedListId = null;
  let librarySubview = null;
  let collectionQuery = "";
  let study = null;
  const terminalStudy = createStudyTerminalController({
    container: page,
    async rateWord(wordId, rating) {
      progress[wordId] = await store.rate(wordId, rating);
    },
    async excludeWord(wordId) {
      await store.setExcluded(wordId, true);
    },
    async refreshWordFlags() {
      wordFlags = await store.getAllWordFlags();
    },
    advanceStudy,
    onError(error) {
      window.alert(`无法保存学习结果：${error.message}`);
    },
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

  function renderCurrentRoute() {
    if (currentRoute === "library") {
      if (librarySubview) {
        const mode = librarySubview;
        const collection = mode === "starred"
          ? buildStarredRows(catalog, progress, wordFlags)
          : { rows: buildMasteredRows(catalog, progress, wordFlags, collectionQuery), practiceIds: [] };
        title.textContent = mode === "starred" ? "我的收藏" : "已掌握";
        renderWordCollection(page, { mode, ...collection, query: collectionQuery }, {
          practice(ids) { beginStudy(ids); },
          async toggleStar(id) {
            await store.setStarred(id, wordFlags[id]?.starred !== true);
            wordFlags = await store.getAllWordFlags();
            renderCurrentRoute();
          },
          async restore(id) {
            await store.setExcluded(id, false);
            wordFlags = await store.getAllWordFlags();
            renderCurrentRoute();
          },
          search(query) { collectionQuery = query; renderCurrentRoute(); },
        });
        return;
      }
      title.textContent = selectedListId ? selectedListId : "听见单词";
      renderLibrary(page, { catalog, progress, wordFlags, selectedListId }, {
        openList(id) { selectedListId = id; librarySubview = null; renderCurrentRoute(); },
        closeList() { selectedListId = null; renderCurrentRoute(); },
        openStarred() { selectedListId = null; librarySubview = "starred"; collectionQuery = ""; renderCurrentRoute(); },
        openMastered() { selectedListId = null; librarySubview = "mastered"; collectionQuery = ""; renderCurrentRoute(); },
        startList(id, newCount) { beginStudy(buildSession({ catalog, progressById: progress, wordFlagsById: wordFlags, listId: id, newCount })); },
        startGlobal() { beginStudy(buildSession({ catalog, progressById: progress, wordFlagsById: wordFlags, listId: null })); },
      });
    } else if (currentRoute === "wrong") {
      renderWrong(page, { catalog, progress, wordFlags }, {
        practice(ids) { beginStudy(ids); },
        async remove(id) { await store.removeWrong(id); progress = await store.getAllProgress(); renderCurrentRoute(); },
      });
    } else if (currentRoute === "stats") {
      renderStats(page, { catalog, progress, dailyStats });
    } else {
      speech.loadVoices();
      renderSettings(page, settings, {
        async save(patch) { settings = await store.saveSettings(patch); renderCurrentRoute(); },
        previewVoice(voiceId) { speech.speak("vocabulary", { rate: settings.speechRate, voiceId }); },
        async exportBackup() {
          const snapshot = { progress, wordFlags, settings, dailyStats, meta: await store.getMeta() };
          await shareBackup(createBackup(snapshot, { catalogVersion: catalog.version, listIds: catalog.lists.map((list) => list.id) }));
        },
        async importBackup(file) {
          try {
            const result = validateBackup(JSON.parse(await file.text()), catalog);
            if (!window.confirm(`可恢复 ${result.matchedWordCount} 个单词；${result.missingWordCount} 个无法匹配。是否覆盖当前进度？`)) return;
            await restoreBackup(store, result);
            [progress, wordFlags, settings, dailyStats] = await Promise.all([
              store.getAllProgress(),
              store.getAllWordFlags(),
              store.getSettings(),
              store.getDailyStats(),
            ]);
            window.alert("备份恢复成功");
            renderCurrentRoute();
          } catch (error) { window.alert(`无法导入：${error.message}`); }
        },
        async clear() {
          if (!window.confirm("确定要清空全部学习进度吗？")) return;
          if (!window.confirm("此操作无法撤销。再次确认清空？")) return;
          await store.clearAll();
          [progress, wordFlags, settings, dailyStats] = await Promise.all([
            store.getAllProgress(),
            store.getAllWordFlags(),
            store.getSettings(),
            store.getDailyStats(),
          ]);
          renderCurrentRoute();
        },
      }, speech.getVoices());
    }
  }

  function beginStudy(ids) {
    if (!ids.length) { window.alert("当前没有需要学习的单词"); return; }
    study = { ids: [...new Set(ids)], index: 0, revealed: false };
    shell.classList.add("study-mode");
    showStudy(true);
    terminalStudy.resetAfterRender();
  }

  async function advanceStudy() {
    study.index += 1;
    study.revealed = false;
    if (study.index >= study.ids.length) {
      const meta = await store.getMeta();
      await store.saveMeta({ completedSessions: (meta.completedSessions ?? 0) + 1 });
      dailyStats = await store.getDailyStats();
      window.alert("本次学习完成");
      setRoute("library");
      return;
    }
    showStudy(settings.autoplay);
    terminalStudy.resetAfterRender();
  }

  function showStudy(shouldSpeak = false) {
    const wordId = study.ids[study.index];
    const word = { ...catalog.words[wordId], ...wordFlags[wordId] };
    renderStudy(page, { word, revealed: study.revealed, index: study.index, total: study.ids.length }, {
      exit() { setRoute(currentRoute); },
      replay() { speech.speak(word.word, { rate: settings.speechRate, voiceId: settings.voiceId }); },
      reveal() { study.revealed = true; showStudy(false); },
      async toggleStar(id) {
        await store.setStarred(id, wordFlags[id]?.starred !== true);
        wordFlags = await store.getAllWordFlags();
        showStudy(false);
      },
      exclude(id) {
        return terminalStudy.exclude(id);
      },
      rate(rating) {
        return terminalStudy.rate(word.id, rating);
      },
    });
    if (shouldSpeak && settings.autoplay) speech.speak(word.word, { rate: settings.speechRate, voiceId: settings.voiceId });
  }

  root.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => setRoute(button.dataset.route)));
  speech.onVoicesChanged(() => { if (currentRoute === "settings" && !study) renderCurrentRoute(); });
  renderCurrentRoute();
}

if (typeof document !== "undefined") {
  const root = document.querySelector("#app");
  if (root) bootstrap(root);
}
