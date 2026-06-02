import { describe, expect, it } from "vitest";

import { getPaymentReturnNoticeCopy } from "@/components/payment-return-notice";

describe("payment return notice", () => {
  it("describes Alipay return as pending until async notification updates balance", () => {
    const copy = getPaymentReturnNoticeCopy(1234);

    expect(copy.title).toBe("支付处理中");
    expect(copy.balance).toContain("12.34");
    expect(copy.description).toContain("支付宝异步通知");
    expect(copy.description).toContain("已到账");
    expect(copy.description).toContain("未到账");
    expect(copy.description).not.toContain("支付成功");
  });
});
