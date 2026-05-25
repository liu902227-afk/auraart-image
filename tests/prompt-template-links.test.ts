import { describe, expect, it } from "vitest";

import { buildPromptTemplateUseHref } from "@/lib/prompt-template-links";

describe("prompt template links", () => {
  it("builds encoded image-generation links for template prompts", () => {
    expect(buildPromptTemplateUseHref("template 1/测试")).toBe("/generate?templateId=template+1%2F%E6%B5%8B%E8%AF%95#studio-composer");
  });
});
