export function renderSettings(container, settings, actions) {
  container.innerHTML = `
    <div class="section-heading"><div><p class="eyebrow dark">PREFERENCES & DATA</p><h2>设置</h2></div></div>
    <section class="panel settings-list">
      <label><span><b>自动播放</b><small>进入卡片时播放英式发音</small></span><input type="checkbox" data-autoplay ${settings.autoplay ? "checked" : ""}></label>
      <label><span><b>发音速度</b><small>当前 ${settings.speechRate.toFixed(1)}×</small></span><input type="range" min="0.6" max="1.2" step="0.1" value="${settings.speechRate}" data-rate></label>
    </section>
    <section class="panel action-list"><h3>进度备份</h3><p>通过 iPhone 分享菜单保存到百度网盘或“文件”。</p><button class="secondary-button" data-export>导出备份</button><button class="secondary-button" data-import>导入备份</button><input type="file" accept="application/json,.json" hidden data-file></section>
    <section class="panel danger-zone"><h3>清空学习进度</h3><p>词库不会删除，但所有复习记录和错题将被清空。</p><button class="danger-button" data-clear>清空进度</button></section>`;
  container.querySelector("[data-autoplay]").addEventListener("change", (event) => actions.save({ autoplay: event.target.checked }));
  container.querySelector("[data-rate]").addEventListener("change", (event) => actions.save({ speechRate: Number(event.target.value) }));
  container.querySelector("[data-export]").addEventListener("click", actions.exportBackup);
  const file = container.querySelector("[data-file]");
  container.querySelector("[data-import]").addEventListener("click", () => file.click());
  file.addEventListener("change", () => file.files[0] && actions.importBackup(file.files[0]));
  container.querySelector("[data-clear]").addEventListener("click", actions.clear);
}
