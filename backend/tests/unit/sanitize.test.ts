import { describe, expect, it } from "vitest";
import { sanitizeMultiline, sanitizeText } from "../../src/utils/sanitize.js";

describe("sanitize", () => {
  it("removes control characters and collapses spaces", () => {
    expect(sanitizeText(" Ada\u0000  Lovelace ")).toBe("Ada Lovelace");
  });

  it("keeps newlines in messages", () => {
    expect(sanitizeMultiline("line 1\r\nline 2")).toBe("line 1\nline 2");
  });
});
