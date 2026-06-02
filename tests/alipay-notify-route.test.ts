import { generateKeyPairSync } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  findRechargeOrderByProviderOrderId: vi.fn(),
  markRechargeOrderPaid: vi.fn()
}));

vi.mock("@/lib/db/recharge-orders", () => dbMocks);

import { POST } from "@/app/api/payments/alipay/notify/route";
import { signAlipayParams } from "@/lib/payments/alipay";

const appKeyPair = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" }
});

const alipayKeyPair = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" }
});

const originalEnv = {
  ALIPAY_APP_ID: process.env.ALIPAY_APP_ID,
  ALIPAY_PRIVATE_KEY: process.env.ALIPAY_PRIVATE_KEY,
  ALIPAY_PUBLIC_KEY: process.env.ALIPAY_PUBLIC_KEY,
  ALIPAY_GATEWAY_URL: process.env.ALIPAY_GATEWAY_URL,
  ALIPAY_NOTIFY_URL: process.env.ALIPAY_NOTIFY_URL,
  ALIPAY_RETURN_URL: process.env.ALIPAY_RETURN_URL,
  ALIPAY_SELLER_ID: process.env.ALIPAY_SELLER_ID,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL
};

function setAlipayEnv() {
  process.env.ALIPAY_APP_ID = "2021000000000000";
  process.env.ALIPAY_PRIVATE_KEY = appKeyPair.privateKey;
  process.env.ALIPAY_PUBLIC_KEY = alipayKeyPair.publicKey;
  process.env.NEXT_PUBLIC_SITE_URL = "https://aura.example";
  delete process.env.ALIPAY_GATEWAY_URL;
  delete process.env.ALIPAY_NOTIFY_URL;
  delete process.env.ALIPAY_RETURN_URL;
  delete process.env.ALIPAY_SELLER_ID;
}

function restoreAlipayEnv() {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

function createSignedNotifyRequest(overrides: Record<string, string> = {}) {
  const params = {
    app_id: "2021000000000000",
    charset: "utf-8",
    sign_type: "RSA2",
    version: "1.0",
    notify_id: "notify-1",
    out_trade_no: "order-1",
    trade_no: "trade-1",
    trade_status: "TRADE_SUCCESS",
    total_amount: "12.34",
    ...overrides
  };
  const body = new URLSearchParams({
    ...params,
    sign: signAlipayParams(
      Object.fromEntries(Object.entries(params).filter(([key]) => key !== "sign_type")),
      alipayKeyPair.privateKey
    )
  });

  return new Request("https://aura.example/api/payments/alipay/notify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
}

describe("Alipay notify route", () => {
  beforeEach(() => {
    setAlipayEnv();
    dbMocks.findRechargeOrderByProviderOrderId.mockReset();
    dbMocks.markRechargeOrderPaid.mockReset();
  });

  afterEach(restoreAlipayEnv);

  it("marks matching paid notifications and returns success text", async () => {
    dbMocks.findRechargeOrderByProviderOrderId.mockResolvedValue({ id: "db-order-1", amount_cents: 1234 });

    const response = await POST(createSignedNotifyRequest());

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe("success");
    expect(dbMocks.markRechargeOrderPaid).toHaveBeenCalledWith({
      orderId: "db-order-1",
      providerTradeId: "trade-1",
      metadata: expect.objectContaining({
        alipay_trade_no: "trade-1",
        alipay_trade_status: "TRADE_SUCCESS"
      })
    });
  });

  it("returns success without crediting for non-success trade statuses", async () => {
    dbMocks.findRechargeOrderByProviderOrderId.mockResolvedValue({ id: "db-order-1", amount_cents: 1234 });

    const response = await POST(createSignedNotifyRequest({ trade_status: "TRADE_CLOSED" }));

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe("success");
    expect(dbMocks.markRechargeOrderPaid).not.toHaveBeenCalled();
  });

  it("acknowledges already-paid duplicate notifications without crediting again", async () => {
    dbMocks.findRechargeOrderByProviderOrderId.mockResolvedValue({ id: "db-order-1", amount_cents: 1234, status: "paid" });

    const response = await POST(createSignedNotifyRequest());

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe("success");
    expect(dbMocks.markRechargeOrderPaid).not.toHaveBeenCalled();
  });

  it("returns fail when the order amount does not match", async () => {
    dbMocks.findRechargeOrderByProviderOrderId.mockResolvedValue({ id: "db-order-1", amount_cents: 9999 });

    const response = await POST(createSignedNotifyRequest());

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toBe("fail");
    expect(dbMocks.markRechargeOrderPaid).not.toHaveBeenCalled();
  });

  it("returns fail for invalid signatures", async () => {
    const body = new URLSearchParams({
      app_id: "2021000000000000",
      charset: "utf-8",
      sign_type: "RSA2",
      version: "1.0",
      out_trade_no: "order-1",
      trade_status: "TRADE_SUCCESS",
      total_amount: "12.34",
      sign: "invalid"
    });
    const request = new Request("https://aura.example/api/payments/alipay/notify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toBe("fail");
  });
});
