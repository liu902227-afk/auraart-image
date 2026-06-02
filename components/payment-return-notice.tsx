"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { formatCnyFromCents } from "@/lib/money";

export function getPaymentReturnNoticeCopy(balanceCents: number) {
  return {
    title: "支付处理中",
    balance: `当前余额：${formatCnyFromCents(balanceCents)}`,
    description: "支付结果以支付宝异步通知为准。余额已更新表示充值已到账；未到账请稍后刷新。"
  };
}

export function PaymentReturnNotice({ balanceCents }: { balanceCents: number }) {
  const router = useRouter();
  const [refreshCount, setRefreshCount] = useState(0);
  const copy = getPaymentReturnNoticeCopy(balanceCents);

  useEffect(() => {
    if (refreshCount >= 3) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      router.refresh();
      setRefreshCount((count) => count + 1);
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [refreshCount, router]);

  return (
    <section className="payment-return-notice" role="status" aria-live="polite">
      <div className="payment-return-notice-header">
        <div>
          <strong>{copy.title}</strong>
          <span>{copy.balance}</span>
        </div>
        <button className="secondary-button compact-button" type="button" onClick={() => router.refresh()}>
          <RefreshCw size={16} aria-hidden="true" />
          刷新余额
        </button>
      </div>
      <p>{copy.description}</p>
    </section>
  );
}
