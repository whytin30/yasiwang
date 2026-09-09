import { buildWrongRows } from "./view-models.js";
import { escapeHtml } from "./html.js";

export function renderWrong(container, { catalog, progress, wordFlags = {}, now = Date.now() }, actions) {
  const rows = buildWrongRows(catalog, progress, wordFlags, now);
  const dueIds = rows.filter((row) => row.due).map((row) => row.id);
  container.innerHTML = `
    <div class="section-heading"><div><p class="eyebrow dark">RETRY & RETAIN</p><h2>错题集</h2></div><span>${rows.length} 个</span></div>
    ${rows.length ? `<button class="primary-button compact" data-practice ${dueIds.length ? "" : "disabled"}>复习到期错题 (${dueIds.length})</button>
      <section class="wrong-list">${rows.map((row) => `
        <article class="wrong-row"><div><b>${escapeHtml(row.word)}</b>${row.phonetic ? `<span>/${escapeHtml(row.phonetic)}/</span>` : ""}<p>${escapeHtml(row.definition || "原表未提供中文释义")}</p><small>${row.listIds.join(" · ")}${row.due ? " · 已到期" : ""} · 累计错误 ${row.errorCount} 次</small></div><button class="text-button" data-remove="${row.id}">移出</button></article>`).join("")}</section>`
      : `<section class="empty-state"><span>◇</span><h3>暂时没有错题</h3><p>选择“忘记”或“模糊”的单词会出现在这里。</p></section>`}`;
  container.querySelector("[data-practice]")?.addEventListener("click", () => actions.practice(dueIds));
  container.querySelectorAll("[data-remove]").forEach((button) => button.addEventListener("click", () => actions.remove(button.dataset.remove)));
}
