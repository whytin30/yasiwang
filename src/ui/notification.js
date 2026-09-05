export function createPageNotifier(root) {
  let hideTimer = null;
  return (message) => {
    const notice = root.querySelector("[data-notice]");
    if (!notice) return;
    if (hideTimer) clearTimeout(hideTimer);
    notice.textContent = message;
    notice.hidden = false;
    hideTimer = setTimeout(() => {
      notice.hidden = true;
      hideTimer = null;
    }, 3000);
  };
}
