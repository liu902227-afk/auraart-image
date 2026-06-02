import { generateKeyPairSync } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AlipayPaymentProvider,
  buildAlipaySignContent,
  formatAlipayAmount,
  signAlipayParams,
  verifyAlipayParams
} from "@/lib/payments/alipay";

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
  process.env.ALIPAY_PRIVATE_KEY = appKeyPair.privateKey.replace(/\n/g, "\\n");
  process.env.ALIPAY_PUBLIC_KEY = alipayKeyPair.publicKey.replace(/\n/g, "\\n");
  process.env.ALIPAY_GATEWAY_URL = "https://openapi.alipay.com/gateway.do";
  process.env.NEXT_PUBLIC_SITE_URL = "https://aura.example";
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

describe("Alipay payment provider", () => {
  beforeEach(setAlipayEnv);
  afterEach(restoreAlipayEnv);

  it("creates PC page-pay URLs with FAST_INSTANT_TRADE_PAY", async () => {
    const provider = new AlipayPaymentProvider();
    const order = await provider.createOrder({
      orderId: "order-1",
      userId: "user-1",
      amountCents: 1234,
      subject: "AuraArt Recharge",
      paymentScene: "pc"
    });
    const url = new URL(order.paymentUrl ?? "");
    const bizContent = JSON.parse(url.searchParams.get("biz_content") ?? "{}") as Record<string, string>;

    expect(order.provider).toBe("alipay");
    expect(order.providerOrderId).toBe("order-1");
    expect(url.searchParams.get("method")).toBe("alipay.trade.page.pay");
    expect(bizContent.product_code).toBe("FAST_INSTANT_TRADE_PAY");
    expect(bizContent.total_amount).toBe("12.34");
    expect(url.searchParams.get("notify_url")).toBe("https://aura.example/api/payments/alipay/notify");
    expect(url.searchParams.get("return_url")).toBe("https://aura.example/wallet?payment=alipay_return");
    expect(verifyAlipayParams(Object.fromEntries(url.searchParams.entries()), appKeyPair.publicKey)).toBe(true);
  });

  it("treats configured site root URLs as Alipay callback bases", async () => {
    process.env.ALIPAY_NOTIFY_URL = "http://47.107.111.190:3301";
    process.env.ALIPAY_RETURN_URL = "http://47.107.111.190:3301/";

    const provider = new AlipayPaymentProvider();
    const order = await provider.createOrder({
      orderId: "order-1",
      userId: "user-1",
      amountCents: 1234,
      subject: "AuraArt Recharge",
      paymentScene: "pc"
    });
    const url = new URL(order.paymentUrl ?? "");

    expect(url.searchParams.get("notify_url")).toBe("http://47.107.111.190:3301/api/payments/alipay/notify");
    expect(url.searchParams.get("return_url")).toBe("http://47.107.111.190:3301/wallet?payment=alipay_return");
  });

  it("creates H5 wap-pay URLs with QUICK_WAP_WAY", async () => {
    const provider = new AlipayPaymentProvider();
    const order = await provider.createOrder({
      orderId: "order-2",
      userId: "user-1",
      amountCents: 5000,
      subject: "AuraArt Recharge",
      paymentScene: "h5"
    });
    const url = new URL(order.paymentUrl ?? "");
    const bizContent = JSON.parse(url.searchParams.get("biz_content") ?? "{}") as Record<string, string>;

    expect(url.searchParams.get("method")).toBe("alipay.trade.wap.pay");
    expect(bizContent.product_code).toBe("QUICK_WAP_WAY");
    expect(bizContent.total_amount).toBe("50.00");
    expect(url.searchParams.get("notify_url")).toBe("https://aura.example/api/payments/alipay/notify");
    expect(url.searchParams.get("return_url")).toBe("https://aura.example/wallet?payment=alipay_return");
    expect(order.metadata).toMatchObject({
      payment_scene: "h5",
      alipay_method: "alipay.trade.wap.pay",
      alipay_product_code: "QUICK_WAP_WAY"
    });
    expect(verifyAlipayParams(Object.fromEntries(url.searchParams.entries()), appKeyPair.publicKey)).toBe(true);
  });

  it("builds sorted sign content without sign and with sign_type", () => {
    expect(buildAlipaySignContent({ b: "2", sign: "signature", sign_type: "RSA2", a: "1" })).toBe("a=1&b=2&sign_type=RSA2");
  });

  it("formats cents as Alipay total_amount", () => {
    expect(formatAlipayAmount(1)).toBe("0.01");
    expect(formatAlipayAmount(1000)).toBe("10.00");
    expect(formatAlipayAmount(123456)).toBe("1234.56");
  });

  it("verifies successful async notifications", async () => {
    const provider = new AlipayPaymentProvider();
    const result = await provider.verifyCallback(createSignedNotifyRequest());

    expect(result).toMatchObject({
      provider: "alipay",
      providerOrderId: "order-1",
      providerTradeId: "trade-1",
      amountCents: 1234,
      status: "paid"
    });
  });

  it("maps non-success trade notifications to cancelled", async () => {
    const provider = new AlipayPaymentProvider();
    const result = await provider.verifyCallback(createSignedNotifyRequest({ trade_status: "TRADE_CLOSED" }));

    expect(result.status).toBe("cancelled");
  });

  it("reports when the configured Alipay public key is actually the app public key", async () => {
    process.env.ALIPAY_PUBLIC_KEY = appKeyPair.publicKey;

    const provider = new AlipayPaymentProvider();

    await expect(provider.verifyCallback(createSignedNotifyRequest())).rejects.toThrow(
      "ALIPAY_PUBLIC_KEY_MUST_BE_ALIPAY_PUBLIC_KEY_NOT_APP_PUBLIC_KEY"
    );
  });
});
