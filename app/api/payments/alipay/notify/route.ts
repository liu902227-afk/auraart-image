import { findRechargeOrderByProviderOrderId, markRechargeOrderPaid } from "@/lib/db/recharge-orders";
import { AlipayPaymentProvider } from "@/lib/payments/alipay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function alipayTextResponse(body: "success" | "fail", status = 200) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8"
    }
  });
}

export async function POST(request: Request) {
  try {
    console.info("[alipay-notify] notification received");

    const provider = new AlipayPaymentProvider();
    const result = await provider.verifyCallback(request);
    const order = await findRechargeOrderByProviderOrderId({
      provider: result.provider,
      providerOrderId: result.providerOrderId
    });

    if (!order || order.amount_cents !== result.amountCents) {
      console.warn("[alipay-notify] order not found or amount mismatch", {
        providerOrderId: result.providerOrderId,
        amountCents: result.amountCents,
        orderAmountCents: order?.amount_cents ?? null
      });
      return alipayTextResponse("fail", 400);
    }

    if (result.status !== "paid") {
      return alipayTextResponse("success");
    }

    if (order.status === "paid") {
      return alipayTextResponse("success");
    }

    await markRechargeOrderPaid({
      orderId: order.id,
      providerTradeId: result.providerTradeId,
      metadata: result.metadata
    });

    return alipayTextResponse("success");
  } catch (error) {
    console.warn("[alipay-notify] failed to process notification", error);
    return alipayTextResponse("fail", 400);
  }
}
