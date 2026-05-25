export function buildGenerationEditHref(params: { jobId: string; assetId: string }): string {
  const searchParams = new URLSearchParams({
    jobId: params.jobId,
    assetId: params.assetId
  });

  return `/edit?${searchParams.toString()}#studio-composer`;
}
