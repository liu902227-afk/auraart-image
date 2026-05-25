import { getMissingBackendEnv, isBackendConfigured } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth";
import { attachSignedUrls } from "@/lib/storage";
import { findProfileById, listWalletLedgerByUser } from "@/lib/db/users";
import { countSavedWorksByUser, listGenerationJobsByUser } from "@/lib/db/generations";
import type { MediaType } from "@/lib/schema";

export async function getAppData(options?: { jobLimit?: number; ledgerLimit?: number; excludeFailedJobs?: boolean; mediaType?: MediaType | "all" }) {
  const backendConfigured = isBackendConfigured();

  if (!backendConfigured) {
    return {
      configured: false,
      authConfigured: false,
      backendConfigured: false,
      missingEnv: getMissingBackendEnv(),
      user: null,
      profile: null,
      savedWorkCount: 0,
      jobs: [],
      ledger: []
    };
  }

  const user = await getCurrentUser();

  if (!user) {
    return {
      configured: true,
      authConfigured: true,
      backendConfigured: true,
      missingEnv: getMissingBackendEnv(),
      user: null,
      profile: null,
      savedWorkCount: 0,
      jobs: [],
      ledger: []
    };
  }

  const [profile, savedWorkCount, jobs, ledger] = await Promise.all([
    findProfileById(user.id),
    countSavedWorksByUser(user.id),
    listGenerationJobsByUser(user.id, options?.jobLimit ?? 12, { excludeFailed: options?.excludeFailedJobs, mediaType: options?.mediaType ?? "image" }),
    listWalletLedgerByUser(user.id, options?.ledgerLimit ?? 30)
  ]);

  return {
    configured: true,
    authConfigured: true,
    backendConfigured: true,
    missingEnv: getMissingBackendEnv(),
    user,
    profile,
    savedWorkCount,
    jobs: attachSignedUrls(jobs),
    ledger
  };
}
