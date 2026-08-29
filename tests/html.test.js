import { expect, it } from "vitest";
import { escapeHtml } from "../src/ui/html.js";

it("keeps angle-bracket phonetic markers visible instead of parsing them as tags", () => {
  expect(escapeHtml("<braddle> & 'test' ")).toBe("&lt;braddle&gt; &amp; &#39;test&#39; ");
});
