import { describe, expect, it } from "vitest";
import * as main from "../src/main.js";

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function terminalControls() {
  const controls = [{ disabled: false }, { disabled: false }, { disabled: false }, { disabled: false }];
  return {
    controls,
    container: {
      querySelectorAll(selector) {
        expect(selector).toBe("[data-rating], [data-exclude]");
        return controls;
      },
    },
  };
}

describe("study terminal action controller", () => {
  it("allows only one mutation and advance while exclusion overlaps rating", async () => {
    expect(main.createStudyTerminalController).toBeTypeOf("function");
    const pending = deferred();
    const { controls, container } = terminalControls();
    let excluded = 0;
    let rated = 0;
    let refreshed = 0;
    let advanced = 0;
    const controller = main.createStudyTerminalController({
      container,
      async excludeWord() { excluded += 1; await pending.promise; },
      async rateWord() { rated += 1; },
      async refreshWordFlags() { refreshed += 1; },
      async advanceStudy() { advanced += 1; },
    });

    const exclusion = controller.exclude("hotel");
    const rating = controller.rate("hotel", "known");

    expect(controls.every(({ disabled }) => disabled)).toBe(true);
    expect({ excluded, rated, refreshed, advanced }).toEqual({ excluded: 1, rated: 0, refreshed: 0, advanced: 0 });

    pending.resolve();
    await expect(Promise.all([exclusion, rating])).resolves.toEqual([true, false]);
    expect({ excluded, rated, refreshed, advanced }).toEqual({ excluded: 1, rated: 0, refreshed: 1, advanced: 1 });
  });

  it("unlocks both terminal controls after handling an action error", async () => {
    expect(main.createStudyTerminalController).toBeTypeOf("function");
    const { controls, container } = terminalControls();
    const errors = [];
    let rated = 0;
    const controller = main.createStudyTerminalController({
      container,
      async excludeWord() { throw new Error("write failed"); },
      async rateWord() { rated += 1; },
      async refreshWordFlags() {},
      async advanceStudy() {},
      onError(error) { errors.push(error.message); },
    });

    await expect(controller.exclude("hotel")).resolves.toBe(false);
    expect(controls.every(({ disabled }) => !disabled)).toBe(true);
    await expect(controller.rate("hotel", "known")).resolves.toBe(true);
    expect(rated).toBe(1);
    expect(errors).toEqual(["write failed"]);
  });

  it("stays locked after success until the next card has rendered", async () => {
    const { container } = terminalControls();
    let excluded = 0;
    let rated = 0;
    const controller = main.createStudyTerminalController({
      container,
      async excludeWord() { excluded += 1; },
      async rateWord() { rated += 1; },
      async refreshWordFlags() {},
      async advanceStudy() {},
    });

    await expect(controller.exclude("hotel")).resolves.toBe(true);
    await expect(controller.rate("museum", "known")).resolves.toBe(false);
    expect({ excluded, rated }).toEqual({ excluded: 1, rated: 0 });

    controller.resetAfterRender();
    await expect(controller.rate("museum", "known")).resolves.toBe(true);
    expect({ excluded, rated }).toEqual({ excluded: 1, rated: 1 });
  });
});
