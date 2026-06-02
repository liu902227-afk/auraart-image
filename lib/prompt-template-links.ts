import type { ApplicationMode } from "@/lib/db/types";

export function buildPromptTemplateUseHref(templateId: string, mode: ApplicationMode = "generate") {
  const params = new URLSearchParams({ templateId });
  return `/${mode === "edit" ? "edit" : "generate"}?${params.toString()}#studio-composer`;
}

export function buildApplicationExampleUseHref(exampleId: string, mode: ApplicationMode = "generate") {
  const params = new URLSearchParams({ applicationExampleId: exampleId });
  return `/${mode === "edit" ? "edit" : "generate"}?${params.toString()}#studio-composer`;
}
