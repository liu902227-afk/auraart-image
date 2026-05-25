import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { AdminRechargeOrdersTable } from "@/components/admin-recharge-orders-table";
import { EmptyState } from "@/components/empty-state";
import { listRechargeOrders, type RechargeOrderStats } from "@/lib/db/recharge-orders";
import type { RechargeOrder } from "@/lib/db/types";
import { formatCnyFromCents } from "@/lib/money";
import { getAppData } from "@/lib/page-data";
import { rechargeOrderStatusSchema } from "@/lib/schema";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const defaultPageSize = 30;
const pageSizeOptions = [10, 20, 30, 50, 100] as const;

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function positiveIntParam(value: string | undefined, fallback: number) {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue)) {
    return fallback;
  }

  return Math.max(1, Math.floor(numberValue));
}

function pageSizeParam(value: string | undefined) {
  const pageSize = Number(value);

  return pageSizeOptions.includes(pageSize as (typeof pageSizeOptions)[number]) ? pageSize : defaultPageSize;
}

function buildRechargeOrdersPageHref(page: number, filters: { query: string; status: string; limit: number }) {
  const params = new URLSearchParams();

  if (page > 1) {
    params.set("page", String(page));
  }

  if (filters.query) {
    params.set("q", filters.query);
  }

  if (filters.status) {
    params.set("status", filters.status);
  }

  if (filters.limit !== defaultPageSize) {
    params.set("limit", String(filters.limit));
  }

  const query = params.toString();
  return query ? `/admin/recharge-orders?${query}` : "/admin/recharge-orders";
}

const emptyStats: RechargeOrderStats = {
  totalAmountCents: 0,
  paidCount: 0,
  paidAmountCents: 0,
  pendingCount: 0,
  pendingAmountCents: 0,
  failedCount: 0,
  cancelledCount: 0,
  refundedCount: 0
};

export default async function AdminRechargeOrdersPage({ searchParams }: PageProps) {
  const params = (await searchParams) ?? {};
  const query = firstParam(params.q) ?? "";
  const rawStatus = firstParam(params.status) ?? "";
  const status = rawStatus ? rechargeOrderStatusSchema.parse(rawStatus) : "";
  const page = positiveIntParam(firstParam(params.page), 1);
  const limit = pageSizeParam(firstParam(params.limit));
  const filters = { query, status, limit };
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  let data: { items: RechargeOrder[]; total: number; stats: RechargeOrderStats } = configured && user?.isAdmin
    ? await listRechargeOrders({ query, status, limit, offset: (page - 1) * limit })
    : { items: [], total: 0, stats: emptyStats };
  const totalPages = Math.max(1, Math.ceil(data.total / limit));
  const currentPage = Math.min(page, totalPages);

  if (configured && user?.isAdmin && page > totalPages && data.total > 0) {
    data = await listRechargeOrders({ query, status, limit, offset: (currentPage - 1) * limit });
  }

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="workspace-header">
        <div>
          <h1>充值订单管理</h1>
          <p>查看第三方支付订单，并对待支付或失败订单进行人工对账。</p>
        </div>
      </div>

      {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以管理充值订单。`} /> : null}
      {configured && !user?.isAdmin ? <EmptyState title="没有管理员权限" description="当前账户没有管理后台权限。" /> : null}

      {user?.isAdmin ? (
        <>
          <form className="filter-bar" method="get">
            <label>
              搜索
              <input name="q" defaultValue={query} placeholder="用户名、邮箱、订单号或交易号" />
            </label>
            <label>
              状态
              <select name="status" defaultValue={status}>
                <option value="">全部</option>
                <option value="pending">待支付</option>
                <option value="paid">已支付</option>
                <option value="failed">失败</option>
                <option value="cancelled">已取消</option>
                <option value="refunded">已退款</option>
              </select>
            </label>
            <label>
              每页
              <select name="limit" defaultValue={String(limit)}>
                {pageSizeOptions.map((option) => (
                  <option key={option} value={option}>{option} 条</option>
                ))}
              </select>
            </label>
            <button className="secondary-button" type="submit">筛选</button>
            <Link className="icon-button compact-button" href="/admin/recharge-orders">重置</Link>
          </form>
          <div className="table-card recharge-orders-card">
            <div className="table-header">
              <div>
                <h2>充值订单</h2>
                <span>按创建时间倒序，共 {data.total} 个订单</span>
              </div>
              <div className="pagination-controls" aria-label="充值订单分页">
                {currentPage > 1 ? (
                  <Link className="secondary-button compact-button" href={buildRechargeOrdersPageHref(currentPage - 1, filters)}>
                    上一页
                  </Link>
                ) : (
                  <span className="secondary-button compact-button disabled-control">上一页</span>
                )}
                <span className="page-indicator">
                  {currentPage}/{totalPages}
                </span>
                {currentPage < totalPages ? (
                  <Link className="secondary-button compact-button" href={buildRechargeOrdersPageHref(currentPage + 1, filters)}>
                    下一页
                  </Link>
                ) : (
                  <span className="secondary-button compact-button disabled-control">下一页</span>
                )}
              </div>
            </div>
            {data.items.length > 0 ? <AdminRechargeOrdersTable orders={data.items} /> : <EmptyState title="暂无订单" description="没有匹配的充值订单。" />}
            <div className="recharge-order-footer">
              <div>
                <span>当前页 {data.items.length} 个 / 共 {data.total} 个</span>
                <strong>订单金额合计：{formatCnyFromCents(data.stats.totalAmountCents)}</strong>
              </div>
              <div className="recharge-order-stats">
                <span>已支付 {data.stats.paidCount} 笔 / {formatCnyFromCents(data.stats.paidAmountCents)}</span>
                <span>待支付 {data.stats.pendingCount} 笔 / {formatCnyFromCents(data.stats.pendingAmountCents)}</span>
                <span>失败 {data.stats.failedCount} 笔</span>
                <span>已取消 {data.stats.cancelledCount} 笔</span>
                <span>已退款 {data.stats.refundedCount} 笔</span>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </AppShell>
  );
}
