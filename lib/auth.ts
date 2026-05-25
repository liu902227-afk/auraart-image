import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

import { isAdminEmail, isBackendConfigured, shouldUseSecureSessionCookie } from "@/lib/env";
import type { Profile } from "@/lib/db/types";
import { findProfileBySessionToken } from "@/lib/db/sessions";
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session";

export type CurrentUser = {
  id: string;
  email: string;
  role: "user" | "admin";
  isAdmin: boolean;
};

export function profileToCurrentUser(profile: Profile): CurrentUser {
  return {
    id: profile.id,
    email: profile.email,
    role: profile.role,
    isAdmin: profile.role === "admin" || isAdminEmail(profile.email)
  };
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (!isBackendConfigured()) {
    return null;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const profile = await findProfileBySessionToken(token);

  return profile ? profileToCurrentUser(profile) : null;
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureSessionCookie(),
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_MAX_AGE_SECONDS
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureSessionCookie(),
    path: "/",
    maxAge: 0
  });
}
