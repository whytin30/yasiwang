import { isDue } from "../domain/scheduler.js";
import { isActiveWord } from "../domain/session-builder.js";
import { summarizeLists } from "./view-models.js";

export function renderLibrary(container, { catalog, progress, wordFlags = {}, selectedListId, now = Date.now() }, actions) {
  const summaries = summarizeLists(catalog, progress, wordFlags, now);
  const activeProgress = Object.entries(progress).filter(([id]) => isActiveWord(id, wordFlags));
  const globalDue = activeProgress.filter(([, record]) => isDue(record, now)).length;
  const learned = activeProgress.length;
  const wrong = activeProgress.filter(([, record]) => record.wrong).length;
  const catalogWordIds = Object.keys(catalog.words);
  const starred = catalogWordIds.filter((id) => wordFlags[id]?.starred === true).length;
  const mastered = catalogWordIds.filter((id) => wordFlags[id]?.excluded === true).length;
  const selected = summaries.find((list) => list.id === selectedListId);

  if (selected) {
    const remaining = selected.wordIds.filter((id) => isActiveWord(id, wordFlags) && !progress[id]).length;
    container.innerHTML = `
      <button class="text-button back-button" data-back>← 全部词库</button>
      <section class="list-detail panel">
        <p class="eyebrow dark">SELECTED LIST</p><h2>${selected.name}</h2>
        <div class="metric-row"><span><b>${selected.total}</b> 单词</span><span><b>${selected.learned}</b> 已学习</span><span><b>${selected.due}</b> 待复习</span><span>当前错词 <b>${selected.wrong}</b></span><span>累计错误 <b>${selected.errorCount}</b> 次</span></div>
        <div class="progress-track"><i style="width:${selected.completion}%"></i></div>
        <label class="field-label" for="new-count">本次新增单词</label>
        <input id="new-count" class="number-input" type="number" min="0" max="${remaining}" value="${Math.min(20, remaining)}" inputmode="numeric" />
        <p class="hint">到期的 ${selected.due} 个复习词会优先加入。剩余新词 ${remaining} 个。</p>
        <button class="primary-button" data-start-list>开始学习</button>
        <button class="secondary-button" data-start-wrong ${selected.wrong ? "" : "disabled"}>练习本 List 错词 (${selected.wrong})</button>
      </section>`;
    container.querySelector("[data-back]").addEventListener("click", actions.closeList);
    container.querySelector("[data-start-list]").addEventListener("click", () => {
      const input = container.querySelector("#new-count");
      actions.startList(selected.id, Math.max(0, Math.min(remaining, Math.trunc(Number(input.value) || 0))));
    });
    container.querySelector("[data-start-wrong]").addEventListener("click", () => actions.startListWrong(selected.wrongIds));
    return;
  }

  container.innerHTML = `
    <section class="summary-card">
      <div><p>今日到期</p><strong>${globalDue}</strong></div>
      <div><p>已学习</p><strong>${learned}</strong></div>
      <div><p>错题</p><strong>${wrong}</strong></div>
      <button class="light-button" data-global ${globalDue ? "" : "disabled"}>复习全部到期词</button>
    </section>
    <section class="collection-quick-entries" aria-label="单词收藏与掌握情况">
      <button class="collection-entry-card" data-open-starred><span aria-hidden="true">★</span><b>我的收藏</b><small>${starred} 个单词</small></button>
      <button class="collection-entry-card" data-open-mastered><span aria-hidden="true">◎</span><b>已掌握</b><small>${mastered} 个单词</small></button>
    </section>
    <div class="section-heading"><div><p class="eyebrow dark">49 WORD LISTS</p><h2>选择词库</h2></div><span>${catalog.lists.length} 个 List</span></div>
    <section class="list-grid">
      ${summaries.map((list) => `
        <button class="list-card" data-list="${list.id}">
          <span class="list-number">${list.name}</span><span class="chevron">↗</span>
          <span class="list-meta">${list.learned} / ${list.total} 已学习${list.due ? ` · ${list.due} 到期` : ""} · 当前错词 ${list.wrong} · 累计错误 ${list.errorCount} 次</span>
          <span class="progress-track"><i style="width:${list.completion}%"></i></span>
        </button>`).join("")}
    </section>`;
  container.querySelector("[data-global]").addEventListener("click", actions.startGlobal);
  container.querySelector("[data-open-starred]").addEventListener("click", actions.openStarred);
  container.querySelector("[data-open-mastered]").addEventListener("click", actions.openMastered);
  container.querySelectorAll("[data-list]").forEach((button) => button.addEventListener("click", () => actions.openList(button.dataset.list)));
}
