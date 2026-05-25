export function buildPromptTemplateUseHref(templateId: string) {
  const params = new URLSearchParams({ templateId });
  return `/generate?${params.toString()}#studio-composer`;
}
