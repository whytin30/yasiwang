import { afterEach, describe, expect, it, vi } from "vitest";
import { createPageNotifier } from "../src/ui/notification.js";

afterEach(() => vi.useRealTimers());

describe("page notifier", () => {
  it("hides a success notice automatically", () => {
    vi.useFakeTimers();
    const notice = { textContent: "", hidden: true };
    const notify = createPageNotifier({ querySelector: () => notice });

    notify("进度已备份到私有 GitHub Gist。");
    expect(notice).toMatchObject({ textContent: "进度已备份到私有 GitHub Gist。", hidden: false });

    vi.advanceTimersByTime(3000);
    expect(notice.hidden).toBe(true);
  });

  it("restarts the dismissal timer when a newer notice appears", () => {
    vi.useFakeTimers();
    const notice = { textContent: "", hidden: true };
    const notify = createPageNotifier({ querySelector: () => notice });

    notify("第一次");
    vi.advanceTimersByTime(2000);
    notify("第二次");
    vi.advanceTimersByTime(1500);
    expect(notice).toMatchObject({ textContent: "第二次", hidden: false });
    vi.advanceTimersByTime(1500);
    expect(notice.hidden).toBe(true);
  });
});
