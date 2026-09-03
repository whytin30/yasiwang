export function createPageNotifier(root) {
  return (message) => {
    const notice = root.querySelector("[data-notice]");
    if (!notice) return;
    notice.textContent = message;
    notice.hidden = false;
  };
}
