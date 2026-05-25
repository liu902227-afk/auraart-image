"use client";

import { Loader2, WalletCards } from "lucide-react";
import { FormEvent, useState } from "react";

import { formatCnyFromCents } from "@/lib/money";

export function AdminBalanceForm() {
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("20.00");
  const [reason, setReason] = useState("运营手动调账");
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/balance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, amount, reason })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "操作失败。");
      }

      setMessage(`${data.profile.email} 当前余额：${formatCnyFromCents(data.profile.balance_cents)}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "操作失败。");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      <label>
        用户邮箱
        <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required />
      </label>
      <label>
        金额变动（元）
        <input
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          type="number"
          step="0.01"
          required
        />
      </label>
      <label>
        原因
        <input value={reason} onChange={(event) => setReason(event.target.value)} required />
      </label>
      <button className="primary-button" type="submit" disabled={isBusy}>
        {isBusy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : <WalletCards size={18} aria-hidden="true" />}
        提交调账
      </button>
      {message ? <p className="form-message">{message}</p> : null}
    </form>
  );
}
