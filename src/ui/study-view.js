import { studyCardModel } from "./view-models.js";
import { escapeHtml } from "./html.js";

export function renderStudy(container, { word, revealed, index, total }, actions) {
  const model = studyCardModel(word, revealed);
  container.innerHTML = `
    <section class="study-screen">
      <div class="study-toolbar"><button class="icon-button" data-exit aria-label="退出学习">×</button><span>${index + 1} / ${total}</span><span class="toolbar-spacer" aria-hidden="true"></span></div>
      <div class="study-progress"><i style="width:${((index + 1) / total) * 100}%"></i></div>
      <button class="word-card ${revealed ? "revealed" : ""}" data-reveal ${revealed ? "disabled" : ""}>
        ${revealed ? `
          <span class="answer-word">${escapeHtml(model.word)}</span>
          ${model.phonetic ? `<span class="answer-phonetic">/${escapeHtml(model.phonetic)}/</span>` : ""}
          <span class="answer-definition">${escapeHtml(model.definition)}</span>` : `
          <span class="sound-orbit">◉</span><span class="listen-label">先听发音</span><span class="tap-label">点击卡片查看答案</span>`}
      </button>
      <button class="replay-button" data-replay type="button">🔊 再听一次</button>
      ${revealed ? `<button class="secondary-button word-star-button" data-star aria-pressed="${word.starred === true}">${word.starred === true ? "★ 已收藏" : "☆ 收藏单词"}</button>
        <div class="rating-grid">
          <button class="rating forgot" data-rating="forgot"><b>忘记</b><span>5 分钟后</span></button>
          <button class="rating fuzzy" data-rating="fuzzy"><b>模糊</b><span>缩短间隔</span></button>
          <button class="rating known" data-rating="known"><b>认识</b><span>进入下一阶段</span></button>
        </div>
        <button class="danger-button mastered-button" data-exclude type="button">标记为已掌握</button>` : ""}
    </section>`;
  container.querySelector("[data-exit]").addEventListener("click", actions.exit);
  container.querySelector("[data-replay]").addEventListener("click", actions.replay);
  if (!revealed) container.querySelector("[data-reveal]").addEventListener("click", actions.reveal);
  container.querySelector("[data-star]")?.addEventListener("click", () => actions.toggleStar(word.id));
  container.querySelector("[data-exclude]")?.addEventListener("click", () => actions.exclude(word.id));
  container.querySelectorAll("[data-rating]").forEach((button) => button.addEventListener("click", async () => {
    button.closest(".rating-grid").querySelectorAll("button").forEach((item) => { item.disabled = true; });
    await actions.rate(button.dataset.rating);
  }));
}
