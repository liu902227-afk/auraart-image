import { describe, expect, it } from "vitest";

import { buildGenerationEditHref } from "@/lib/generation-edit-link";

describe("generation edit links", () => {
  it("builds encoded image-edit links for a generated asset", () => {
    expect(buildGenerationEditHref({ jobId: "job 1", assetId: "asset/1" })).toBe(
      "/edit?jobId=job+1&assetId=asset%2F1#studio-composer"
    );
  });
});
