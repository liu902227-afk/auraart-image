import { describe, expect, it } from "vitest";

import { estimatePriceCents } from "@/lib/models";

describe("estimatePriceCents", () => {
  it("scales by model, count, quality, and resolution", () => {
    expect(
      estimatePriceCents({
        model: "gpt-image-2",
        n: 1,
        quality: "medium",
        resolution: "1K"
      })
    ).toBe(920);

    expect(
      estimatePriceCents({
        model: "banana-pro-custom",
        n: 2,
        quality: "high",
        resolution: "2K"
      })
    ).toBe(6480);
  });
});
