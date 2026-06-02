import { describe, expect, it } from "vitest";

import { buildApplicationExampleUseHref, buildPromptTemplateUseHref } from "@/lib/prompt-template-links";

describe("prompt template links", () => {
  it("builds encoded image-generation links for template prompts", () => {
    expect(buildPromptTemplateUseHref("template 1/测试")).toBe("/generate?templateId=template+1%2F%E6%B5%8B%E8%AF%95#studio-composer");
  });

  it("builds image-edit links for edit application templates", () => {
    expect(buildPromptTemplateUseHref("template-2", "edit")).toBe("/edit?templateId=template-2#studio-composer");
  });

  it("builds separate links for application examples", () => {
    expect(buildApplicationExampleUseHref("example-1", "edit")).toBe("/edit?applicationExampleId=example-1#studio-composer");
  });
});
