"use client";

import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { RechargeOrder } from "@/lib/db/types";
import { formatCnyFromCents } from "@/lib/money";

function statusLabel(status: RechargeOrder["status"]) {
  const labels = {
    pending: "待支付",
    paid: "已支付",
    failed: "失败",
    cancelled: "已取消",
    refunded: "已退款"
  };

  return labels[status];
}

function displayUserName(order: RechargeOrder) {
  return order.user_display_name?.trim() || order.user_email || order.user_id;
}

function AdminRechargeOrderRow({ order }: { order: RechargeOrder }) {
  const router = useRouter();
  const [reason, setReason] = useState("后台人工对账");
  const [message, setMessage] = useState("");
  const [busyAction, setBusyAction] = useState<"paid" | "cancelled" | "">("");
  const canReconcile = ["pending", "failed"].includes(order.status);

  async function reconcile(status: "paid" | "cancelled") {
    setBusyAction(status);
    setMessage("");

    try {
      const response = await fetch(`/api/admin/recharge-orders/${order.id}/reconcile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "对账失败。");
      }

      setMessage("对账已完成。");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "对账失败。");
    } finally {
      setBusyAction("");
    }
  }

  return (
    <tr>
      <td>
        <strong>{displayUserName(order)}</strong>
        {order.user_email ? <span className="muted-block">{order.user_email}</span> : null}
        <span className="muted-block">{order.id}</span>
      </td>
      <td>{formatCnyFromCents(order.amount_cents)}</td>
      <td>
        <span className={`status-pill ${order.status}`}>{statusLabel(order.status)}</span>
      </td>
      <td>
        <span>{order.provider}</span>
        <span className="muted-block">{order.provider_order_id}</span>
        {order.provider_trade_id ? <span className="muted-block">{order.provider_trade_id}</span> : null}
      </td>
      <td>{new Date(order.created_at).toLocaleString("zh-CN")}</td>
      <td>{order.paid_at ? new Date(order.paid_at).toLocaleString("zh-CN") : "未支付"}</td>
      <td>
        <div className="inline-controls">
          <input value={reason} onChange={(event) => setReason(event.target.value)} disabled={!canReconcile} />
          <button className="icon-button compact-button" type="button" onClick={() => reconcile("paid")} disabled={!canReconcile || busyAction !== ""}>
            {busyAction === "paid" ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
            入账
          </button>
          <button className="icon-button compact-button danger-button" type="button" onClick={() => reconcile("cancelled")} disabled={!canReconcile || busyAction !== ""}>
            {busyAction === "cancelled" ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
            取消
          </button>
        </div>
        {message ? <span className="row-message">{message}</span> : null}
      </td>
    </tr>
  );
}

export function AdminRechargeOrdersTable({ orders }: { orders: RechargeOrder[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>用户名 / 订单</th>
          <th>金额</th>
          <th>状态</th>
          <th>渠道单号</th>
          <th>创建时间</th>
          <th>支付时间</th>
          <th>对账</th>
        </tr>
      </thead>
      <tbody>
        {orders.map((order) => (
          <AdminRechargeOrderRow key={order.id} order={order} />
        ))}
      </tbody>
    </table>
  );
}
