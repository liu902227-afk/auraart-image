import { NextResponse } from "next/server";

import { profileToCurrentUser, setSessionCookie } from "@/lib/auth";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken, getSessionExpiresAt } from "@/lib/auth/session";
import { createSessionRecord } from "@/lib/db/sessions";
import { findProfileByEmailWithPassword } from "@/lib/db/users";
import { getMissingBackendEnv, isBackendConfigured } from "@/lib/env";
import { signInSchema } from "@/lib/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!isBackendConfigured()) {
      const missingEnv = getMissingBackendEnv();
      console.error("[auth:sign-in] backend is not configured", { missingEnv });

      return NextResponse.json(
        { error: `Missing backend configuration: ${missingEnv.join(", ") || "unknown"}` },
        { status: 503 }
      );
    }

    const body = signInSchema.parse(await request.json());
    console.info("[auth:sign-in] request received", { email: body.email.toLowerCase() });
    const profile = await findProfileByEmailWithPassword(body.email);

    if (!profile || !(await verifyPassword(body.password, profile.password_hash))) {
      console.warn("[auth:sign-in] invalid credentials", { email: body.email.toLowerCase() });
      return NextResponse.json({ error: "邮箱或密码不正确。" }, { status: 401 });
    }

    const token = createSessionToken();
    const expiresAt = getSessionExpiresAt();

    await createSessionRecord({ userId: profile.id, token, expiresAt });

    const response = NextResponse.json({ user: profileToCurrentUser(profile) });
    setSessionCookie(response, token, expiresAt);

    return response;
  } catch (error) {
    console.error("[auth:sign-in] failed", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "登录失败。" },
      { status: 400 }
    );
  }
}
