import { escapeHtml } from "./html.js";

function formatBytes(bytes = 0) { return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`; }

export function renderSettings(container, settings, actions, voices = [], audioCacheStats = { count: 0, bytes: 0 }) {
  const voiceOptions = voices.map((voice) => `<option value="${escapeHtml(voice.id)}" ${settings.voiceId === voice.id ? "selected" : ""}>${escapeHtml(voice.name)}（${escapeHtml(voice.lang)}）${voice.recommended ? " · 高清推荐" : ""}</option>`).join("");
  container.innerHTML = `
    <div class="section-heading"><div><p class="eyebrow dark">PREFERENCES & DATA</p><h2>设置</h2></div></div>
    <section class="panel settings-list">
      <label><span><b>自动播放</b><small>进入卡片时播放英语发音</small></span><input type="checkbox" data-autoplay ${settings.autoplay ? "checked" : ""}></label>
      <label><span><b>发音速度</b><small>当前 ${settings.speechRate.toFixed(1)}×</small></span><input type="range" min="0.6" max="1.2" step="0.1" value="${settings.speechRate}" data-rate></label>
      <label class="voice-row"><span><b>发音音色</b><small>${voices.length ? `本机可用 ${voices.length} 种英语音色` : "使用本机自动音色"}</small></span><select data-voice><option value="" ${settings.voiceId ? "" : "selected"}>自动选择（优先高清女声）</option>${voiceOptions}</select></label>
      <button class="secondary-button voice-preview" data-preview type="button">🔊 试听当前音色</button>
    </section>
    <section class="panel action-list"><h3>进度备份</h3><p>通过 iPhone 分享菜单保存到百度网盘或“文件”。</p><button class="secondary-button" data-export>导出备份</button><button class="secondary-button" data-import>导入备份</button><input type="file" accept="application/json,.json" hidden data-file></section>
    <section class="panel action-list"><h3>词典发音缓存</h3><p>已缓存 ${audioCacheStats.count} 条录音，${formatBytes(audioCacheStats.bytes)}。仅在首次播放时下载；清理不会删除学习记录。</p><button class="secondary-button" data-clear-audio type="button">清理发音缓存</button><button class="secondary-button" data-attributions type="button">发音来源与许可证</button></section>
    <section class="panel danger-zone"><h3>清空学习进度</h3><p>词库不会删除，但所有复习记录和错题将被清空。</p><button class="danger-button" data-clear>清空进度</button></section>`;
  container.querySelector("[data-autoplay]").addEventListener("change", (event) => actions.save({ autoplay: event.target.checked }));
  container.querySelector("[data-rate]").addEventListener("change", (event) => actions.save({ speechRate: Number(event.target.value) }));
  const voiceSelect = container.querySelector("[data-voice]");
  voiceSelect.addEventListener("change", (event) => actions.save({ voiceId: event.target.value }));
  container.querySelector("[data-preview]").addEventListener("click", () => actions.previewVoice(voiceSelect.value));
  container.querySelector("[data-export]").addEventListener("click", actions.exportBackup);
  const file = container.querySelector("[data-file]");
  container.querySelector("[data-import]").addEventListener("click", () => file.click());
  file.addEventListener("change", () => file.files[0] && actions.importBackup(file.files[0]));
  container.querySelector("[data-clear-audio]").addEventListener("click", actions.clearAudioCache);
  container.querySelector("[data-attributions]").addEventListener("click", actions.openAttributions);
  container.querySelector("[data-clear]").addEventListener("click", actions.clear);
}
