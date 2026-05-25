"use client";

import { Loader2, WalletCards, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import type { AdminUserListItem } from "@/lib/db/users";
import { formatCnyFromCents } from "@/lib/money";

type AdjustmentMode = "increase" | "decrease";

function signedAmount(mode: AdjustmentMode, amount: string) {
  const normalized = amount.trim().replace(/^[+-]/, "");
  return mode === "increase" ? normalized : `-${normalized}`;
}

function BalanceAdjustmentModal({ user, onClose }: { user: AdminUserListItem; onClose: () => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<AdjustmentMode>("increase");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isBusy, onClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");

    try {
      const response = await fetch(`/api/admin/users/${user.id}/balance-adjustments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: signedAmount(mode, amount),
          reason: mode === "increase" ? "后台手动增加余额" : "后台手动减少余额"
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "调账失败。");
      }

      router.refresh();
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "调账失败。");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="modal-overlay" role="presentation" onMouseDown={() => !isBusy && onClose()}>
      <form
        className="modal-panel balance-adjustment-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="balance-adjustment-title"
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">Balance</p>
            <h2 id="balance-adjustment-title">手动调账</h2>
            <p className="form-message">
              {user.email} 当前余额：{formatCnyFromCents(user.balance_cents)}
            </p>
          </div>
          <button className="icon-button compact-button" type="button" onClick={onClose} disabled={isBusy} aria-label="关闭弹窗">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="balance-adjustment-mode" aria-label="调账方式">
          <button className={mode === "increase" ? "active" : ""} type="button" onClick={() => setMode("increase")} disabled={isBusy}>
            增加余额
          </button>
          <button className={mode === "decrease" ? "active" : ""} type="button" onClick={() => setMode("decrease")} disabled={isBusy}>
            减少余额
          </button>
        </div>

        <label>
          调整金额（元）
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            type="number"
            min="0.01"
            step="0.01"
            placeholder="20.00"
            required
          />
        </label>

        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={isBusy || !amount}>
            {isBusy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : <WalletCards size={18} aria-hidden="true" />}
            确定
          </button>
          <button className="secondary-button" type="button" onClick={onClose} disabled={isBusy}>
            取消
          </button>
        </div>
        {message ? <p className="form-message error">{message}</p> : null}
      </form>
    </div>
  );
}

function AdminUserRow({ user, onOpenAdjustment }: { user: AdminUserListItem; onOpenAdjustment: (user: AdminUserListItem) => void }) {
  return (
    <tr>
      <td>
        <strong>{user.email}</strong>
        <span className="muted-block">{user.display_name ?? "未设置昵称"}</span>
      </td>
      <td>{formatCnyFromCents(user.balance_cents)}</td>
      <td>{user.generation_count}</td>
      <td>{formatCnyFromCents(user.total_spent_cents)}</td>
      <td>{user.last_generation_at ? new Date(user.last_generation_at).toLocaleString("zh-CN") : "暂无"}</td>
      <td>
        <span className="status-pill">{user.role === "admin" ? "管理员" : "普通用户"}</span>
      </td>
      <td>
        <button className="icon-button compact-button" type="button" onClick={() => onOpenAdjustment(user)}>
          <WalletCards size={16} aria-hidden="true" />
          手动调账
        </button>
      </td>
    </tr>
  );
}

export function AdminUsersTable({ users }: { users: AdminUserListItem[] }) {
  const [adjustmentUser, setAdjustmentUser] = useState<AdminUserListItem | null>(null);

  return (
    <>
      <div className="table-card">
        <table>
          <thead>
            <tr>
              <th>用户</th>
              <th>余额</th>
              <th>生成次数</th>
              <th>累计扣费</th>
              <th>最近使用</th>
              <th>角色</th>
              <th>手动调账</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <AdminUserRow key={user.id} user={user} onOpenAdjustment={setAdjustmentUser} />
            ))}
          </tbody>
        </table>
      </div>
      {adjustmentUser ? <BalanceAdjustmentModal user={adjustmentUser} onClose={() => setAdjustmentUser(null)} /> : null}
    </>
  );
}
