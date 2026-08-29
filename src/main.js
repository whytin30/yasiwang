import "./styles.css";

export const routes = {
  library: { label: "词库", icon: "▦" },
  wrong: { label: "错题", icon: "◇" },
  stats: { label: "统计", icon: "↗" },
  settings: { label: "设置", icon: "⚙" },
};

export function renderShell(root) {
  root.innerHTML = `
    <section class="app-shell">
      <header class="topbar">
        <p class="eyebrow">IELTS · LISTEN & RECALL</p>
        <h1>听见单词</h1>
      </header>
      <section class="page" id="page"><p class="loading">正在准备词库…</p></section>
      <nav class="bottom-nav" aria-label="主导航">
        ${Object.entries(routes).map(([key, route], index) => `
          <button type="button" data-route="${key}" class="nav-item${index === 0 ? " active" : ""}">
            <span aria-hidden="true">${route.icon}</span><span>${route.label}</span>
          </button>`).join("")}
      </nav>
    </section>`;
}

if (typeof document !== "undefined") {
  const root = document.querySelector("#app");
  if (root) renderShell(root);
}
