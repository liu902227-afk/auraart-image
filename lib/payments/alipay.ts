import { createSign, createVerify } from "node:crypto";

import { getOptionalEnv, getRequiredEnv, getSiteUrl } from "@/lib/env";
import type { CreatePaymentOrderInput, CreatePaymentOrderResult, PaymentProvider, VerifiedPaymentResult } from "@/lib/payments/types";

const ALIPAY_PROVIDER = "alipay";
const DEFAULT_GATEWAY_URL = "https://openapi.alipay.com/gateway.do";
const DEFAULT_NOTIFY_PATH = "/api/payments/alipay/notify";
const DEFAULT_RETURN_PATH = "/wallet?payment=alipay_return";
const SUCCESS_TRADE_STATUSES = new Set(["TRADE_SUCCESS", "TRADE_FINISHED"]);

type AlipayConfig = {
  appId: string;
  privateKey: string;
  publicKey: string;
  gatewayUrl: string;
  notifyUrl: string;
  returnUrl: string;
  sellerId?: string;
};

type AlipayPaymentMethod = {
  method: "alipay.trade.page.pay" | "alipay.trade.wap.pay";
  productCode: "FAST_INSTANT_TRADE_PAY" | "QUICK_WAP_WAY";
};

export function formatAlipayAmount(amountCents: number): string {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("INVALID_MONEY_AMOUNT");
  }

  return (amountCents / 100).toFixed(2);
}

export function getAlipayPaymentMethod(paymentScene: CreatePaymentOrderInput["paymentScene"]): AlipayPaymentMethod {
  if (paymentScene === "h5") {
    return {
      method: "alipay.trade.wap.pay",
      productCode: "QUICK_WAP_WAY"
    };
  }

  return {
    method: "alipay.trade.page.pay",
    productCode: "FAST_INSTANT_TRADE_PAY"
  };
}

export function buildAlipaySignContent(
  params: Record<string, string | undefined>,
  options?: { excludeSignType?: boolean }
): string {
  return Object.entries(params)
    .filter(([key, value]) => {
      if (key === "sign" || value === undefined || value === "") {
        return false;
      }

      return !(options?.excludeSignType && key === "sign_type");
    })
    .sort(([leftKey], [rightKey]) => (leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

export function signAlipayParams(params: Record<string, string | undefined>, privateKey: string): string {
  const sign = createSign("RSA-SHA256");
  sign.update(buildAlipaySignContent(params), "utf8");
  return sign.sign(privateKey, "base64");
}

export function verifyAlipayParams(
  params: Record<string, string | undefined>,
  publicKey: string,
  options?: { excludeSignType?: boolean }
): boolean {
  const signature = params.sign;

  if (!signature) {
    return false;
  }

  const verify = createVerify("RSA-SHA256");
  verify.update(buildAlipaySignContent(params, options), "utf8");
  return verify.verify(publicKey, signature, "base64");
}

export function publicKeyMatchesPrivateKey(privateKey: string, publicKey: string): boolean {
  try {
    const probe = "auraart-alipay-key-check";
    const signature = createSign("RSA-SHA256").update(probe, "utf8").sign(privateKey, "base64");

    return createVerify("RSA-SHA256").update(probe, "utf8").verify(publicKey, signature, "base64");
  } catch {
    return false;
  }
}

function normalizePem(value: string, label: "PRIVATE KEY" | "PUBLIC KEY"): string {
  const normalized = value.replace(/\\n/g, "\n").trim();

  if (normalized.includes("-----BEGIN")) {
    return normalized;
  }

  const body = normalized.match(/.{1,64}/g)?.join("\n") ?? normalized;
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----`;
}

function defaultAbsoluteUrl(path: string): string {
  return new URL(path, getSiteUrl()).toString();
}

function configuredAbsoluteUrl(value: string | undefined, defaultPath: string): string {
  if (!value) {
    return defaultAbsoluteUrl(defaultPath);
  }

  const url = new URL(value.trim());

  if (url.pathname === "/" && !url.search && !url.hash) {
    return new URL(defaultPath, url).toString();
  }

  return url.toString();
}

function getAlipayConfig(): AlipayConfig {
  return {
    appId: getRequiredEnv("ALIPAY_APP_ID"),
    privateKey: normalizePem(getRequiredEnv("ALIPAY_PRIVATE_KEY"), "PRIVATE KEY"),
    publicKey: normalizePem(getRequiredEnv("ALIPAY_PUBLIC_KEY"), "PUBLIC KEY"),
    gatewayUrl: getOptionalEnv("ALIPAY_GATEWAY_URL") ?? DEFAULT_GATEWAY_URL,
    notifyUrl: configuredAbsoluteUrl(getOptionalEnv("ALIPAY_NOTIFY_URL"), DEFAULT_NOTIFY_PATH),
    returnUrl: configuredAbsoluteUrl(getOptionalEnv("ALIPAY_RETURN_URL"), DEFAULT_RETURN_PATH),
    sellerId: getOptionalEnv("ALIPAY_SELLER_ID")
  };
}

function formatAlipayTimestamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");

  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  ].join(" ");
}

function toRecord(formData: FormData): Record<string, string> {
  const params: Record<string, string> = {};

  for (const [key, value] of formData.entries()) {
    params[key] = String(value);
  }

  return params;
}

function amountToCents(amount: string | undefined): number | null {
  if (!amount || !/^\d+(\.\d{1,2})?$/.test(amount)) {
    return null;
  }

  const [yuan, cents = ""] = amount.split(".");
  const amountCents = Number(yuan) * 100 + Number(cents.padEnd(2, "0"));
  return Number.isSafeInteger(amountCents) ? amountCents : null;
}

function buildPaymentParams(input: CreatePaymentOrderInput, config: AlipayConfig): Record<string, string> {
  const paymentMethod = getAlipayPaymentMethod(input.paymentScene);
  const bizContent = {
    out_trade_no: input.orderId,
    product_code: paymentMethod.productCode,
    total_amount: formatAlipayAmount(input.amountCents),
    subject: input.subject
  };

  return {
    app_id: config.appId,
    method: paymentMethod.method,
    format: "JSON",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: formatAlipayTimestamp(),
    version: "1.0",
    notify_url: config.notifyUrl,
    return_url: config.returnUrl,
    biz_content: JSON.stringify(bizContent)
  };
}

function buildPaymentUrl(params: Record<string, string>, config: AlipayConfig): string {
  const signedParams = {
    ...params,
    sign: signAlipayParams(params, config.privateKey)
  };
  const url = new URL(config.gatewayUrl);

  for (const [key, value] of Object.entries(signedParams)) {
    url.searchParams.set(key, value);
  }

  return url.toString();
}

export class AlipayPaymentProvider implements PaymentProvider {
  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    const config = getAlipayConfig();
    const paymentMethod = getAlipayPaymentMethod(input.paymentScene);
    const params = buildPaymentParams(input, config);

    return {
      provider: ALIPAY_PROVIDER,
      providerOrderId: input.orderId,
      paymentUrl: buildPaymentUrl(params, config),
      metadata: {
        payment_scene: input.paymentScene,
        alipay_method: paymentMethod.method,
        alipay_product_code: paymentMethod.productCode,
        notify_url: config.notifyUrl,
        return_url: config.returnUrl
      }
    };
  }

  async verifyCallback(request: Request): Promise<VerifiedPaymentResult> {
    const config = getAlipayConfig();
    const params = toRecord(await request.formData());

    if (params.app_id !== config.appId) {
      throw new Error("INVALID_ALIPAY_APP_ID");
    }

    if (config.sellerId && params.seller_id !== config.sellerId) {
      throw new Error("INVALID_ALIPAY_SELLER_ID");
    }

    if (publicKeyMatchesPrivateKey(config.privateKey, config.publicKey)) {
      throw new Error("ALIPAY_PUBLIC_KEY_MUST_BE_ALIPAY_PUBLIC_KEY_NOT_APP_PUBLIC_KEY");
    }

    if (!verifyAlipayParams(params, config.publicKey, { excludeSignType: true })) {
      throw new Error("INVALID_ALIPAY_SIGNATURE");
    }

    const amountCents = amountToCents(params.total_amount);

    if (amountCents === null || !params.out_trade_no) {
      throw new Error("INVALID_ALIPAY_CALLBACK");
    }

    return {
      provider: ALIPAY_PROVIDER,
      providerOrderId: params.out_trade_no,
      providerTradeId: params.trade_no ?? null,
      amountCents,
      status: SUCCESS_TRADE_STATUSES.has(params.trade_status ?? "") ? "paid" : "cancelled",
      metadata: {
        alipay_trade_no: params.trade_no ?? null,
        alipay_trade_status: params.trade_status ?? null,
        alipay_notify_id: params.notify_id ?? null,
        alipay_buyer_id: params.buyer_id ?? null,
        alipay_seller_id: params.seller_id ?? null
      }
    };
  }
}
