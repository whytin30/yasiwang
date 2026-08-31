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
import { renderWrong } from "./ui/wrong-view.js";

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
  let settings = {};
  let dailyStats = {};
  let currentRoute = "library";
  let selectedListId = null;
  let study = null;

  try {
    await store.init();
    [progress, settings, dailyStats] = await Promise.all([store.getAllProgress(), store.getSettings(), store.getDailyStats()]);
  } catch (error) {
    page.innerHTML = `<section class="error-state"><h2>无法打开本地学习记录</h2><p>${error.message}</p><button class="secondary-button" onclick="location.reload()">重新加载</button></section>`;
    return;
  }

  function updateNavigation() {
    root.querySelectorAll("[data-route]").forEach((button) => button.classList.toggle("active", button.dataset.route === currentRoute));
  }

  function setRoute(route) {
    speech.stop();
    study = null;
    currentRoute = route;
    selectedListId = route === "library" ? selectedListId : null;
    shell.classList.remove("study-mode");
    title.textContent = routes[route].label;
    updateNavigation();
    renderCurrentRoute();
  }

  function renderCurrentRoute() {
    if (currentRoute === "library") {
      title.textContent = selectedListId ? selectedListId : "听见单词";
      renderLibrary(page, { catalog, progress, selectedListId }, {
        openList(id) { selectedListId = id; renderCurrentRoute(); },
        closeList() { selectedListId = null; renderCurrentRoute(); },
        startList(id, newCount) { beginStudy(buildSession({ catalog, progressById: progress, listId: id, newCount })); },
        startGlobal() { beginStudy(buildSession({ catalog, progressById: progress, listId: null })); },
      });
    } else if (currentRoute === "wrong") {
      renderWrong(page, { catalog, progress }, {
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
          const snapshot = { progress, settings, dailyStats, meta: await store.getMeta() };
          await shareBackup(createBackup(snapshot, { catalogVersion: catalog.version, listIds: catalog.lists.map((list) => list.id) }));
        },
        async importBackup(file) {
          try {
            const result = validateBackup(JSON.parse(await file.text()), catalog);
            if (!window.confirm(`可恢复 ${result.matchedWordCount} 个单词；${result.missingWordCount} 个无法匹配。是否覆盖当前进度？`)) return;
            await restoreBackup(store, result);
            [progress, settings, dailyStats] = await Promise.all([store.getAllProgress(), store.getSettings(), store.getDailyStats()]);
            window.alert("备份恢复成功");
            renderCurrentRoute();
          } catch (error) { window.alert(`无法导入：${error.message}`); }
        },
        async clear() {
          if (!window.confirm("确定要清空全部学习进度吗？")) return;
          if (!window.confirm("此操作无法撤销。再次确认清空？")) return;
          await store.clearAll();
          [progress, settings, dailyStats] = await Promise.all([store.getAllProgress(), store.getSettings(), store.getDailyStats()]);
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
  }

  function showStudy(shouldSpeak = false) {
    const word = catalog.words[study.ids[study.index]];
    renderStudy(page, { word, revealed: study.revealed, index: study.index, total: study.ids.length }, {
      exit() { setRoute(currentRoute); },
      replay() { speech.speak(word.word, { rate: settings.speechRate, voiceId: settings.voiceId }); },
      reveal() { study.revealed = true; showStudy(false); },
      async rate(rating) {
        progress[word.id] = await store.rate(word.id, rating);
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
