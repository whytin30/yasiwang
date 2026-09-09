import { studyCardModel } from "./view-models.js";
import { escapeHtml } from "./html.js";

export function renderStudy(container, { word, revealed, index, total }, actions) {
  const model = studyCardModel(word, revealed);
  const starLabel = word.starred === true ? "★" : "☆";
  const starAriaLabel = `${word.starred === true ? "取消收藏" : "收藏"} ${model.word}`;
  const wordCard = revealed ? `<div class="word-card revealed">
        <button type="button" class="text-button word-star-button" data-star aria-pressed="${word.starred === true}" aria-label="${escapeHtml(starAriaLabel)}">${starLabel}</button>
        <span class="answer-word">${escapeHtml(model.word)}</span>
        ${model.phonetic ? `<span class="answer-phonetic">/${escapeHtml(model.phonetic)}/</span>` : ""}
        <span class="answer-definition">${escapeHtml(model.definition)}</span>
        <span class="answer-error-count">累计错误 ${word.errorCount ?? 0} 次</span>
      </div>` : `<button type="button" class="word-card" data-reveal>
        <span class="sound-orbit">◉</span><span class="listen-label">先听发音</span><span class="tap-label">点击卡片查看答案</span>
      </button>`;
  container.innerHTML = `
    <section class="study-screen">
      <div class="study-toolbar"><button class="icon-button" data-exit aria-label="退出学习">×</button><span>${index + 1} / ${total}</span><span class="toolbar-spacer" aria-hidden="true"></span></div>
      <div class="study-progress"><i style="width:${((index + 1) / total) * 100}%"></i></div>
      ${wordCard}
      ${revealed ? `<div class="study-actions">
          <button class="replay-button" data-replay type="button">🔊 再听一次</button>
          <div class="rating-grid">
            <button class="rating forgot" data-rating="forgot"><b>忘记</b><span>5 分钟后</span></button>
            <button class="rating fuzzy" data-rating="fuzzy"><b>模糊</b><span>缩短间隔</span></button>
            <button class="rating known" data-rating="known"><b>认识</b><span>进入下一阶段</span></button>
          </div>
          <button class="danger-button mastered-button" data-exclude type="button">标记为已掌握</button></div>` : `<button class="replay-button" data-replay type="button">🔊 再听一次</button>`}
    </section>`;
  container.querySelector("[data-exit]").addEventListener("click", actions.exit);
  container.querySelector("[data-replay]").addEventListener("click", actions.replay);
  if (!revealed) container.querySelector("[data-reveal]").addEventListener("click", actions.reveal);
  const starButton = container.querySelector("[data-star]");
  const excludeButton = container.querySelector("[data-exclude]");
  starButton?.addEventListener("click", () => actions.toggleStar(word.id, starButton));
  excludeButton?.addEventListener("click", () => actions.exclude(word.id, excludeButton));
  container.querySelectorAll("[data-rating]").forEach((button) => button.addEventListener("click", () => actions.rate(button.dataset.rating, button)));
}
