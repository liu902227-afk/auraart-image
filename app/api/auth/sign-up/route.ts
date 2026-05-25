import { NextResponse } from "next/server";

import { profileToCurrentUser, setSessionCookie } from "@/lib/auth";
import { hashPassword } from "@/lib/auth/password";
import { createSessionToken, getSessionExpiresAt } from "@/lib/auth/session";
import { createSessionRecord } from "@/lib/db/sessions";
import { createProfileWithInitialBalance } from "@/lib/db/users";
import { getMissingBackendEnv, isBackendConfigured } from "@/lib/env";
import { signUpSchema } from "@/lib/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isDuplicateEmailError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ER_DUP_ENTRY";
}

export async function POST(request: Request) {
  try {
    if (!isBackendConfigured()) {
      const missingEnv = getMissingBackendEnv();
      console.error("[auth:sign-up] backend is not configured", { missingEnv });

      return NextResponse.json(
        { error: `Missing backend configuration: ${missingEnv.join(", ") || "unknown"}` },
        { status: 503 }
      );
    }

    const body = signUpSchema.parse(await request.json());
    console.info("[auth:sign-up] request received", { email: body.email.toLowerCase() });
    const profile = await createProfileWithInitialBalance({
      email: body.email,
      passwordHash: await hashPassword(body.password),
      displayName: body.displayName
    });
    const token = createSessionToken();
    const expiresAt = getSessionExpiresAt();

    await createSessionRecord({ userId: profile.id, token, expiresAt });

    const response = NextResponse.json({ user: profileToCurrentUser(profile) });
    setSessionCookie(response, token, expiresAt);

    return response;
  } catch (error) {
    if (isDuplicateEmailError(error)) {
      console.warn("[auth:sign-up] duplicate email");
      return NextResponse.json({ error: "该邮箱已注册。" }, { status: 409 });
    }

    console.error("[auth:sign-up] failed", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "注册失败。" },
      { status: 400 }
    );
  }
}
