import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn()
}));

const rechargeOrderMocks = vi.hoisted(() => ({
  createRechargeOrder: vi.fn()
}));

const paymentMocks = vi.hoisted(() => ({
  createOrder: vi.fn()
}));

const serverDataMocks = vi.hoisted(() => ({
  ensureProfileForUser: vi.fn(),
  getDatabaseErrorMessage: vi.fn((error: unknown) => {
    if (error && typeof error === "object" && "issues" in error) {
      const issues = (error as { issues?: Array<{ message?: string }> }).issues;
      return issues?.[0]?.message ?? "请求参数无效。";
    }

    return error instanceof Error ? error.message : "未知错误";
  })
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: authMocks.getCurrentUser
}));

vi.mock("@/lib/server-data", () => ({
  ensureProfileForUser: serverDataMocks.ensureProfileForUser,
  getDatabaseErrorMessage: serverDataMocks.getDatabaseErrorMessage
}));

vi.mock("@/lib/db/recharge-orders", () => ({
  createRechargeOrder: rechargeOrderMocks.createRechargeOrder
}));

vi.mock("@/lib/payments/alipay", () => ({
  AlipayPaymentProvider: vi.fn(function AlipayPaymentProvider() {
    return {
      createOrder: paymentMocks.createOrder
    };
  })
}));

import { POST } from "@/app/api/wallet/recharge/route";

function rechargeRequest(body: Record<string, unknown>) {
  return new Request("https://aura.example/api/wallet/recharge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

describe("wallet recharge route", () => {
  beforeEach(() => {
    authMocks.getCurrentUser.mockReset();
    rechargeOrderMocks.createRechargeOrder.mockReset();
    paymentMocks.createOrder.mockReset();
    serverDataMocks.ensureProfileForUser.mockReset();
    serverDataMocks.getDatabaseErrorMessage.mockClear();
  });

  it("requires a signed-in user", async () => {
    authMocks.getCurrentUser.mockResolvedValue(null);

    const response = await POST(rechargeRequest({ amount: "10.00", paymentScene: "h5" }));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: "请先登录。" });
    expect(paymentMocks.createOrder).not.toHaveBeenCalled();
    expect(rechargeOrderMocks.createRechargeOrder).not.toHaveBeenCalled();
  });

  it("rejects recharge amounts below 10 yuan", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "user-1", email: "user@example.com", isAdmin: false });
    serverDataMocks.ensureProfileForUser.mockResolvedValue({ id: "user-1" });

    const response = await POST(rechargeRequest({ amount: "9.99", paymentScene: "h5" }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "充值金额最低 10 元起" });
    expect(paymentMocks.createOrder).not.toHaveBeenCalled();
    expect(rechargeOrderMocks.createRechargeOrder).not.toHaveBeenCalled();
  });

  it("creates H5 Alipay recharge orders and persists the payment scene metadata", async () => {
    const paymentUrl = "https://openapi.alipay.com/gateway.do?method=alipay.trade.wap.pay";
    authMocks.getCurrentUser.mockResolvedValue({ id: "user-1", email: "user@example.com", isAdmin: false });
    serverDataMocks.ensureProfileForUser.mockResolvedValue({ id: "user-1" });
    paymentMocks.createOrder.mockResolvedValue({
      provider: "alipay",
      providerOrderId: "provider-order-1",
      paymentUrl,
      metadata: {
        payment_scene: "h5",
        alipay_method: "alipay.trade.wap.pay",
        alipay_product_code: "QUICK_WAP_WAY"
      }
    });
    rechargeOrderMocks.createRechargeOrder.mockResolvedValue({
      id: "db-order-1",
      provider: "alipay",
      provider_order_id: "provider-order-1",
      amount_cents: 2000,
      metadata: {}
    });

    const response = await POST(rechargeRequest({ amount: "20.00", paymentScene: "h5" }));

    expect(response.status).toBe(200);
    expect(paymentMocks.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        amountCents: 2000,
        subject: "AuraArt 余额充值",
        paymentScene: "h5"
      })
    );
    expect(rechargeOrderMocks.createRechargeOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        provider: "alipay",
        providerOrderId: "provider-order-1",
        amountCents: 2000,
        metadata: expect.objectContaining({
          payment_scene: "h5",
          alipay_method: "alipay.trade.wap.pay",
          alipay_product_code: "QUICK_WAP_WAY",
          payment_url: paymentUrl
        })
      })
    );
    await expect(response.json()).resolves.toMatchObject({ paymentUrl });
  });
});
