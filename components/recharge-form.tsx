"use client";

import { CreditCard, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { formatCnyFromCents } from "@/lib/money";

const quickAmounts = ["10.00", "20.00", "50.00", "100.00"];

function detectPaymentScene() {
  if (typeof navigator === "undefined") {
    return "pc";
  }

  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? "h5" : "pc";
}

export function RechargeForm() {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/wallet/recharge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, paymentScene: detectPaymentScene() })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "充值失败。");
      }

      if (data.profile?.balance_cents !== undefined) {
        setMessage(`充值成功，当前余额：${formatCnyFromCents(data.profile.balance_cents)}`);
      } else if (data.paymentUrl) {
        window.location.assign(data.paymentUrl);
        return;
      } else {
        setMessage(`充值订单已创建：${data.order.provider_order_id}`);
      }
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "充值失败。");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <form className="recharge-panel" onSubmit={submit}>
      <div className="section-heading">
        <p className="eyebrow">Recharge</p>
        <h2>支付宝充值</h2>
        <p>充值后可立即用于生成、编辑和保存作品。</p>
      </div>

      <label>
        充值金额（元）
        <input
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          type="number"
          min="10"
          step="0.01"
          placeholder="最低10元起"
          required
        />
      </label>

      <div className="quick-amounts" aria-label="快捷金额">
        {quickAmounts.map((item) => (
          <button key={item} type="button" onClick={() => setAmount(item)}>
            {formatCnyFromCents(Number(item) * 100)}
          </button>
        ))}
      </div>

      <button className="primary-button" type="submit" disabled={isBusy}>
        {isBusy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : <CreditCard size={18} aria-hidden="true" />}
        立即充值
      </button>
      {message ? <p className="form-message">{message}</p> : null}
    </form>
  );
}
