import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSessionToken, hashSessionToken, toMysqlDateTime } from "@/lib/auth/session";
import { shouldUseSecureSessionCookie } from "@/lib/env";

describe("local auth helpers", () => {
  it("hashes and verifies passwords with scrypt", async () => {
    const hash = await hashPassword("correct-password");

    expect(hash).toMatch(/^scrypt:/);
    await expect(verifyPassword("correct-password", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", hash)).resolves.toBe(false);
  });

  it("hashes session tokens without storing raw tokens", () => {
    const token = createSessionToken();
    const tokenHash = hashSessionToken(token);

    expect(token).not.toBe(tokenHash);
    expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("serializes dates for MySQL datetime fields", () => {
    expect(toMysqlDateTime(new Date("2026-05-18T08:00:00.000Z"))).toBe("2026-05-18 08:00:00");
  });

  it("uses the site URL to decide whether session cookies require HTTPS", () => {
    const previousSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const previousExplicitValue = process.env.AURAART_SESSION_COOKIE_SECURE;

    try {
      delete process.env.AURAART_SESSION_COOKIE_SECURE;

      process.env.NEXT_PUBLIC_SITE_URL = "http://example.com";
      expect(shouldUseSecureSessionCookie()).toBe(false);

      process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
      expect(shouldUseSecureSessionCookie()).toBe(true);

      process.env.AURAART_SESSION_COOKIE_SECURE = "0";
      expect(shouldUseSecureSessionCookie()).toBe(false);
    } finally {
      if (previousSiteUrl === undefined) {
        delete process.env.NEXT_PUBLIC_SITE_URL;
      } else {
        process.env.NEXT_PUBLIC_SITE_URL = previousSiteUrl;
      }

      if (previousExplicitValue === undefined) {
        delete process.env.AURAART_SESSION_COOKIE_SECURE;
      } else {
        process.env.AURAART_SESSION_COOKIE_SECURE = previousExplicitValue;
      }
    }
  });
});
