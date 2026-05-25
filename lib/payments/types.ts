export type PaymentScene = "pc" | "h5";

export type CreatePaymentOrderInput = {
  orderId: string;
  userId: string;
  amountCents: number;
  subject: string;
  paymentScene: PaymentScene;
};

export type CreatePaymentOrderResult = {
  provider: string;
  providerOrderId: string;
  providerTradeId?: string | null;
  paymentUrl?: string | null;
  metadata?: Record<string, unknown>;
};

export type VerifiedPaymentResult = {
  provider: string;
  providerOrderId: string;
  providerTradeId?: string | null;
  amountCents: number;
  status: "paid" | "failed" | "cancelled";
  metadata?: Record<string, unknown>;
};

export type PaymentProvider = {
  createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult>;
  verifyCallback(request: Request): Promise<VerifiedPaymentResult>;
};
