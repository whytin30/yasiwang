import { describe, expect, it } from "vitest";
import { routes } from "../src/main.js";

describe("application routes", () => {
  it("exposes the four bottom navigation destinations", () => {
    expect(Object.keys(routes)).toEqual(["library", "wrong", "stats", "settings"]);
  });
});
