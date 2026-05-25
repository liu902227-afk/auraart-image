import { describe, expect, it } from "vitest";

import { MAX_SAVED_WORKS, getSavedWorkLimitMessage, normalizeRequestedWorkCount } from "@/lib/generation-limits";

describe("generation library limits", () => {
  it("normalizes requested work counts", () => {
    expect(normalizeRequestedWorkCount(Number.NaN)).toBe(1);
    expect(normalizeRequestedWorkCount(0)).toBe(1);
    expect(normalizeRequestedWorkCount(3.8)).toBe(3);
  });

  it("allows requests within the saved work limit", () => {
    expect(getSavedWorkLimitMessage(MAX_SAVED_WORKS - 2, 2)).toBeNull();
  });

  it("blocks requests when the library is full", () => {
    expect(getSavedWorkLimitMessage(MAX_SAVED_WORKS, 1)).toContain("已达到 200 张上限");
  });

  it("blocks requests that would exceed the remaining capacity", () => {
    expect(getSavedWorkLimitMessage(MAX_SAVED_WORKS - 1, 2)).toContain("还可保存 1 张");
  });
});
