import { normalizeAuraArtService, type AuraArtService } from "@/lib/service-boundary";

const BACKEND_KEYS = ["DATABASE_URL"] as const;
const DISABLE_BACKEND_FLAG = "AURAART_DISABLE_BACKEND";
const SESSION_COOKIE_SECURE_KEY = "AURAART_SESSION_COOKIE_SECURE";

export function getRequiredEnv(name: string): string {
  const value = process.env[name];

  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function getOptionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value : undefined;
}

export function isBackendConfigured(): boolean {
  if (getOptionalEnv(DISABLE_BACKEND_FLAG) === "1") {
    return false;
  }

  return BACKEND_KEYS.every((key) => Boolean(getOptionalEnv(key)));
}

export function getMissingBackendEnv(): string[] {
  if (getOptionalEnv(DISABLE_BACKEND_FLAG) === "1") {
    return [...BACKEND_KEYS];
  }

  return BACKEND_KEYS.filter((key) => !getOptionalEnv(key));
}

export function getLocalStorageDir(): string {
  return getOptionalEnv("LOCAL_STORAGE_DIR") ?? "./storage/generation-assets";
}

export function getAdminEmails(): string[] {
  return (getOptionalEnv("ADMIN_EMAILS") ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) {
    return false;
  }

  return getAdminEmails().includes(email.toLowerCase());
}

export function getSiteUrl(): string {
  return getOptionalEnv("NEXT_PUBLIC_SITE_URL") ?? "http://localhost:3000";
}

export function getAuraArtService(): AuraArtService {
  return normalizeAuraArtService(getOptionalEnv("AURAART_SERVICE"));
}

export function shouldUseSecureSessionCookie(): boolean {
  const explicitValue = getOptionalEnv(SESSION_COOKIE_SECURE_KEY)?.toLowerCase();

  if (explicitValue) {
    return explicitValue !== "0" && explicitValue !== "false";
  }

  try {
    return new URL(getSiteUrl()).protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}
