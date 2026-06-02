import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { PaymentReturnNotice } from "@/components/payment-return-notice";
import { RechargeForm } from "@/components/recharge-form";
import { listGenerationModels } from "@/lib/db/models";
import { listWalletLedgerByUserPage } from "@/lib/db/users";
import { formatCnyFromCents } from "@/lib/money";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function dateParam(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function buildWalletPageHref(page: number, filters: { model: string; startDate: string; endDate: string }) {
  const params = new URLSearchParams();

  if (page > 1) {
    params.set("page", String(page));
  }

  if (filters.model) {
    params.set("model", filters.model);
  }

  if (filters.startDate) {
    params.set("startDate", filters.startDate);
  }

  if (filters.endDate) {
    params.set("endDate", filters.endDate);
  }

  const query = params.toString();
  return query ? `/wallet?${query}` : "/wallet";
}

export default async function WalletPage({ searchParams }: PageProps) {
  const params = (await searchParams) ?? {};
  const page = Math.max(1, Number(firstParam(params.page) ?? 1));
  const model = firstParam(params.model) ?? "";
  const payment = firstParam(params.payment) ?? "";
  const startDate = dateParam(firstParam(params.startDate) ?? "");
  const endDate = dateParam(firstParam(params.endDate) ?? "");
  const filters = { model, startDate, endDate };
  const limit = 20;
  const { configured, authConfigured, user, profile, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  const models = configured && user ? await listGenerationModels({ modelType: "image" }) : [];
  let ledgerData = configured && user
    ? await listWalletLedgerByUserPage({ userId: user.id, limit, offset: (page - 1) * limit, ...filters })
    : { items: [], total: 0, totalSpentCents: 0 };
  const totalPages = Math.max(1, Math.ceil(ledgerData.total / limit));
  const currentPage = Math.min(page, totalPages);

  if (configured && user && page > totalPages && ledgerData.total > 0) {
    ledgerData = await listWalletLedgerByUserPage({ userId: user.id, limit, offset: (currentPage - 1) * limit, ...filters });
  }

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="workspace-header">
        <div>
          <p className="eyebrow">Wallet</p>
          <h1>余额与会员权益</h1>
        </div>
        <div className="balance-badge wallet-total">
          <span>当前余额</span>
          <strong>{formatCnyFromCents(profile?.balance_cents ?? 0)}</strong>
        </div>
      </div>

      {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以查看余额流水。`} /> : null}
      {configured && !user ? <EmptyState title="请先登录" description="登录后可充值并查看自己的余额流水。" /> : null}
      {user && payment === "alipay_return" ? <PaymentReturnNotice balanceCents={profile?.balance_cents ?? 0} /> : null}

      {user ? (
        <div className="wallet-layout">
          <RechargeForm />

          <div className="wallet-ledger-area">
            <form className="filter-bar ledger-filter" method="get">
              <label>
                开始日期
                <input name="startDate" type="date" defaultValue={startDate} />
              </label>
              <label>
                结束日期
                <input name="endDate" type="date" defaultValue={endDate} />
              </label>
              <label>
                调用模型
                <select name="model" defaultValue={model}>
                  <option value="">全部</option>
                  {models.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.display_name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="secondary-button" type="submit">
                筛选
              </button>
              <Link className="icon-button compact-button" href="/wallet">
                重置
              </Link>
            </form>

            <div className="table-card">
              <div className="table-header">
                <div>
                  <h2>使用日志</h2>
                  <span>
                    共 {ledgerData.total} 条记录，当前条件总花费 {formatCnyFromCents(ledgerData.totalSpentCents)}
                  </span>
                </div>
                <div className="pagination-controls" aria-label="使用日志分页">
                  {currentPage > 1 ? (
                    <Link className="secondary-button compact-button" href={buildWalletPageHref(currentPage - 1, filters)}>
                      上一页
                    </Link>
                  ) : (
                    <span className="secondary-button compact-button disabled-control">上一页</span>
                  )}
                  <span className="page-indicator">
                    {currentPage}/{totalPages}
                  </span>
                  {currentPage < totalPages ? (
                    <Link className="secondary-button compact-button" href={buildWalletPageHref(currentPage + 1, filters)}>
                      下一页
                    </Link>
                  ) : (
                    <span className="secondary-button compact-button disabled-control">下一页</span>
                  )}
                </div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>模型</th>
                    <th>原因</th>
                    <th>变动</th>
                    <th>余额</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerData.items.map((item) => (
                    <tr key={item.id}>
                      <td>{new Date(item.created_at).toLocaleString("zh-CN")}</td>
                      <td>{item.model_name ?? item.model_id ?? "无"}</td>
                      <td>{item.reason}</td>
                      <td className={item.amount_cents > 0 ? "positive" : "negative"}>
                        {item.amount_cents > 0 ? `+${formatCnyFromCents(item.amount_cents)}` : formatCnyFromCents(item.amount_cents)}
                      </td>
                      <td>{formatCnyFromCents(item.balance_after_cents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {ledgerData.items.length === 0 ? <EmptyState title="暂无流水" description="充值、生成扣费或退款后会显示记录。" /> : null}
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
