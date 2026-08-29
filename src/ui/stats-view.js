import { buildStatsModel } from "./view-models.js";

export function renderStats(container, { catalog, progress, dailyStats, now = Date.now() }) {
  const stats = buildStatsModel(catalog, progress, dailyStats, now);
  const max = Math.max(1, ...stats.activity.map((day) => day.ratings));
  container.innerHTML = `
    <div class="section-heading"><div><p class="eyebrow dark">YOUR MOMENTUM</p><h2>学习统计</h2></div></div>
    <section class="stat-grid"><div><strong>${stats.learned}</strong><span>已学习</span></div><div><strong>${stats.wrong}</strong><span>错题</span></div><div><strong>${stats.total - stats.learned}</strong><span>未学习</span></div></section>
    <section class="panel"><h3>最近 7 天</h3><div class="activity-chart">${stats.activity.map((day) => `<div><i style="height:${Math.max(4, (day.ratings / max) * 100)}%"></i><b>${day.ratings}</b><span>${day.date.slice(5)}</span></div>`).join("")}</div></section>
    <section class="panel"><h3>复习阶段</h3><div class="stage-list">${Array.from({ length: 10 }, (_, stage) => `<div><span>阶段 ${stage + 1}</span><b>${stats.stageCounts[stage] ?? 0}</b></div>`).join("")}</div></section>`;
}
