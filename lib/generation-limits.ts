export const MAX_SAVED_WORKS = 200;

export function normalizeRequestedWorkCount(count: number): number {
  if (!Number.isFinite(count)) {
    return 1;
  }

  return Math.max(1, Math.floor(count));
}

export function getSavedWorkLimitMessage(usedSlots: number, requestedSlots: number): string | null {
  const safeUsedSlots = Math.max(0, Math.floor(usedSlots));
  const safeRequestedSlots = normalizeRequestedWorkCount(requestedSlots);
  const remainingSlots = MAX_SAVED_WORKS - safeUsedSlots;

  if (remainingSlots <= 0) {
    return `作品库已达到 ${MAX_SAVED_WORKS} 张上限，请先删除作品库内容后再生成新的图片。`;
  }

  if (safeRequestedSlots > remainingSlots) {
    return `作品库最多保存 ${MAX_SAVED_WORKS} 张，还可保存 ${remainingSlots} 张，请减少生成张数或先删除作品。`;
  }

  return null;
}
