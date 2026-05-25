import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { adminBalanceSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";
import { adminAdjustBalance } from "@/lib/db/wallet";
import { findProfileByEmail } from "@/lib/db/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const body = adminBalanceSchema.parse(await request.json());
    const targetProfile = await findProfileByEmail(body.email);

    if (!targetProfile) {
      throw new Error("找不到目标用户。");
    }

    const balanceCents = await adminAdjustBalance({
      userId: targetProfile.id,
      deltaCents: body.amount,
      reason: body.reason,
      adminId: user.id
    });

    return NextResponse.json({
      profile: {
        ...targetProfile,
        balance_cents: balanceCents
      }
    });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
