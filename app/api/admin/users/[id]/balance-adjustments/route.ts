import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { adminAdjustBalance } from "@/lib/db/wallet";
import { adminBalanceAdjustmentSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id } = await params;
    const body = adminBalanceAdjustmentSchema.parse(await request.json());
    const balanceCents = await adminAdjustBalance({
      userId: id,
      deltaCents: body.amount,
      reason: body.reason,
      adminId: user.id
    });

    return NextResponse.json({ balance_cents: balanceCents });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
