import { escapeHtml } from "./html.js";

function wordRow(row, { showRestore }) {
  const starLabel = row.starred ? "★ 取消收藏" : "☆ 收藏单词";
  return `<article class="collection-row">
    <div class="collection-copy">
      <div><b>${escapeHtml(row.word)}</b>${row.phonetic ? `<span>/${escapeHtml(row.phonetic)}/</span>` : ""}</div>
      <p>${escapeHtml(row.definition || "原表未提供中文释义")}</p>
      <span class="status-badge ${row.excluded ? "mastered" : "active"}">${row.excluded ? "已掌握" : "学习中"}</span>
    </div>
    <div class="collection-actions">
      <button class="text-button" data-star="${escapeHtml(row.id)}" aria-pressed="${row.starred === true}">${starLabel}</button>
      ${showRestore ? `<button class="secondary-button" data-restore="${escapeHtml(row.id)}">恢复学习</button>` : ""}
    </div>
  </article>`;
}

function emptyState(mode) {
  return mode === "mastered"
    ? `<section class="empty-state"><span>◎</span><h3>暂无已掌握单词</h3><p>在学习卡片中标记的单词会出现在这里。</p></section>`
    : `<section class="empty-state"><span>☆</span><h3>暂无收藏单词</h3><p>在学习卡片中收藏单词，方便之后集中练习。</p></section>`;
}

export function renderWordCollection(container, { mode, rows, practiceIds, query }, actions) {
  const mastered = mode === "mastered";
  const title = mastered ? "已掌握单词" : "收藏单词";
  const safeQuery = escapeHtml(query || "");
  const activeElement = globalThis.document?.activeElement;
  const restoreSearchFocus = mastered
    && activeElement?.matches?.("[data-search]")
    && container.contains?.(activeElement);
  const selection = restoreSearchFocus
    ? [activeElement.selectionStart, activeElement.selectionEnd, activeElement.selectionDirection]
    : null;

  container.innerHTML = `
    <div class="section-heading"><div><p class="eyebrow dark">${mastered ? "MASTERED WORDS" : "STARRED WORDS"}</p><h2>${title}</h2></div><span>${rows.length} 个</span></div>
    ${mastered ? `<label class="field-label" for="collection-search">搜索已掌握单词</label><input id="collection-search" class="collection-search" data-search type="search" value="${safeQuery}" placeholder="输入英文或中文释义" />` : `<button class="primary-button compact" data-practice ${practiceIds.length ? "" : "disabled"}>练习收藏单词 (${practiceIds.length})</button>`}
    ${rows.length ? `<section class="collection-list">${rows.map((row) => wordRow(row, { showRestore: mastered })).join("")}</section>` : emptyState(mode)}`;

  container.querySelector("[data-practice]")?.addEventListener("click", () => actions.practice(practiceIds));
  const searchInput = container.querySelector("[data-search]");
  searchInput?.addEventListener("input", (event) => actions.search(event.currentTarget.value));
  container.querySelectorAll("[data-star]").forEach((button) => button.addEventListener("click", () => actions.toggleStar(button.dataset.star, button)));
  container.querySelectorAll("[data-restore]").forEach((button) => button.addEventListener("click", () => actions.restore(button.dataset.restore, button)));

  if (restoreSearchFocus && searchInput) {
    const [start, end, direction] = selection;
    searchInput.focus();
    searchInput.setSelectionRange(start, end, direction);
  }
}
