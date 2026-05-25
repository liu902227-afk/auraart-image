import { AlipayPaymentProvider } from "@/lib/payments/alipay";
import type { PaymentProvider } from "@/lib/payments/types";

export function getPaymentProvider(): PaymentProvider {
  return new AlipayPaymentProvider();
}
