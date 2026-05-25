"use client";

import { Eye, X } from "lucide-react";
import { useEffect, useState } from "react";

import type { UsageLogItem } from "@/lib/db/generations";
import { formatCnyFromCents } from "@/lib/money";

type ErrorPreview = {
  jobId: string;
  message: string;
};

function paramText(params: Record<string, unknown>, key: string) {
  const value = params[key];

  if (typeof value === "string" && value.trim()) {
    return value;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return "未记录";
}

function operationLabel(type: UsageLogItem["operation_type"]) {
  return type === "edit" ? "编辑" : "生成";
}

function displayUserName(item: UsageLogItem) {
  return item.user_display_name?.trim() || item.user_email || item.user_id;
}

function ErrorModal({ error, onClose }: { error: ErrorPreview; onClose: () => void }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="modal-panel usage-error-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="usage-error-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">Error</p>
            <h2 id="usage-error-title">完整错误报错</h2>
            <p className="form-message">{error.jobId}</p>
          </div>
          <button className="icon-button compact-button" type="button" onClick={onClose} aria-label="关闭弹窗">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <pre className="usage-error-message">{error.message}</pre>
      </div>
    </div>
  );
}

export function AdminUsageLogsTable({ items }: { items: UsageLogItem[] }) {
  const [selectedError, setSelectedError] = useState<ErrorPreview | null>(null);

  return (
    <>
      <table className="usage-log-table">
        <colgroup>
          <col className="usage-user-col" />
          <col className="usage-model-col" />
          <col className="usage-info-col" />
          <col className="usage-cost-col" />
          <col className="usage-status-col" />
          <col className="usage-assets-col" />
          <col className="usage-time-col" />
          <col className="usage-time-col" />
          <col className="usage-error-col" />
        </colgroup>
        <thead>
          <tr>
            <th>用户名</th>
            <th>模型</th>
            <th>使用信息</th>
            <th>费用</th>
            <th>状态</th>
            <th>产物</th>
            <th>创建时间</th>
            <th>完成时间</th>
            <th className="usage-error-cell">错误</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <strong>{displayUserName(item)}</strong>
                <span className="muted-block">{item.user_email}</span>
                <span className="muted-block">{item.id}</span>
              </td>
              <td>{item.model_name ?? item.model_id}</td>
              <td>
                <div className="usage-detail-stack">
                  <span className={`usage-operation ${item.operation_type}`}>{operationLabel(item.operation_type)}</span>
                  <span className="usage-detail-meta">
                    {paramText(item.params, "aspectRatio")} / {paramText(item.params, "quality")} / {paramText(item.params, "resolution")}
                  </span>
                </div>
              </td>
              <td>{formatCnyFromCents(item.estimated_cost_cents)}</td>
              <td>
                <span className={`status-pill ${item.status}`}>{item.status}</span>
              </td>
              <td>{item.asset_count}</td>
              <td>{new Date(item.created_at).toLocaleString("zh-CN")}</td>
              <td>{item.completed_at ? new Date(item.completed_at).toLocaleString("zh-CN") : "未完成"}</td>
              <td className="usage-error-cell">
                {item.error_message ? (
                  <button
                    className="inline-error-button"
                    type="button"
                    title={item.error_message}
                    onClick={() => setSelectedError({ jobId: item.id, message: item.error_message ?? "" })}
                  >
                    <Eye size={15} aria-hidden="true" />
                    查看
                  </button>
                ) : (
                  <span className="usage-empty-error">无</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {selectedError ? <ErrorModal error={selectedError} onClose={() => setSelectedError(null)} /> : null}
    </>
  );
}
