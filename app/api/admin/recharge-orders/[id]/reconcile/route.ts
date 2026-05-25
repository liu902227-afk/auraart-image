import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { cancelRechargeOrder, markRechargeOrderPaid } from "@/lib/db/recharge-orders";
import { reconcileRechargeOrderSchema } from "@/lib/schema";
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
    const body = reconcileRechargeOrderSchema.parse(await request.json());

    if (body.status === "paid") {
      const result = await markRechargeOrderPaid({
        orderId: id,
        adminId: user.id,
        reason: body.reason,
        metadata: { reconcile_reason: body.reason }
      });

      return NextResponse.json({ order: result.order, balance_cents: result.balanceCents });
    }

    const order = await cancelRechargeOrder({
      orderId: id,
      adminId: user.id,
      reason: body.reason
    });

    return NextResponse.json({ order });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
