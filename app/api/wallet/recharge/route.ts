import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { getCurrentUser } from "@/lib/auth";
import { rechargeBalanceSchema } from "@/lib/schema";
import { getDatabaseErrorMessage, ensureProfileForUser } from "@/lib/server-data";
import { createRechargeOrder } from "@/lib/db/recharge-orders";
import { AlipayPaymentProvider } from "@/lib/payments/alipay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录。" }, { status: 401 });
    }

    await ensureProfileForUser(user);

    const body = rechargeBalanceSchema.parse(await request.json());
    const paymentProvider = new AlipayPaymentProvider();
    const orderId = randomUUID();
    const paymentOrder = await paymentProvider.createOrder({
      orderId,
      userId: user.id,
      amountCents: body.amount,
      subject: "AuraArt 余额充值",
      paymentScene: body.paymentScene
    });
    const order = await createRechargeOrder({
      userId: user.id,
      provider: paymentOrder.provider,
      providerOrderId: paymentOrder.providerOrderId,
      amountCents: body.amount,
      metadata: {
        ...paymentOrder.metadata,
        payment_url: paymentOrder.paymentUrl ?? null
      }
    });

    return NextResponse.json({ order, paymentUrl: paymentOrder.paymentUrl ?? null });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
