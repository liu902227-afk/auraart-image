import Link from "next/link";

import { AdminUsageLogsTable } from "@/components/admin-usage-logs-table";
import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import type { UsageLogItem } from "@/lib/db/generations";
import { listUsageLogs } from "@/lib/db/generations";
import { listGenerationModels } from "@/lib/db/models";
import type { GenerationModelRow } from "@/lib/db/types";
import { formatCnyFromCents } from "@/lib/money";
import { getAppData } from "@/lib/page-data";
import { generationStatusSchema } from "@/lib/schema";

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

function buildUsageLogsPageHref(page: number, filters: { query: string; model: string; status: string; limit: number }) {
  const params = new URLSearchParams();

  if (page > 1) {
    params.set("page", String(page));
  }

  if (filters.query) {
    params.set("q", filters.query);
  }

  if (filters.model) {
    params.set("model", filters.model);
  }

  if (filters.status) {
    params.set("status", filters.status);
  }

  if (filters.limit !== defaultPageSize) {
    params.set("limit", String(filters.limit));
  }

  const query = params.toString();
  return query ? `/admin/usage-logs?${query}` : "/admin/usage-logs";
}

export default async function AdminUsageLogsPage({ searchParams }: PageProps) {
  const params = (await searchParams) ?? {};
  const query = firstParam(params.q) ?? "";
  const model = firstParam(params.model) ?? "";
  const rawStatus = firstParam(params.status) ?? "";
  const status = rawStatus ? generationStatusSchema.parse(rawStatus) : "";
  const page = positiveIntParam(firstParam(params.page), 1);
  const limit = pageSizeParam(firstParam(params.limit));
  const filters = { query, model, status, limit };
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  let data: { items: UsageLogItem[]; total: number; totalCostCents: number } = { items: [], total: 0, totalCostCents: 0 };
  let models: GenerationModelRow[] = [];

  if (configured && user?.isAdmin) {
    [data, models] = await Promise.all([
      listUsageLogs({ query, model, status, limit, offset: (page - 1) * limit }),
      listGenerationModels()
    ]);
  }

  const totalPages = Math.max(1, Math.ceil(data.total / limit));
  const currentPage = Math.min(page, totalPages);

  if (configured && user?.isAdmin && page > totalPages && data.total > 0) {
    data = await listUsageLogs({ query, model, status, limit, offset: (currentPage - 1) * limit });
  }

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="workspace-header">
        <div>
          <h1>使用日志</h1>
          <p>按用户、模型和状态查看生成任务、扣费和错误信息。</p>
        </div>
      </div>

      {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以查看使用日志。`} /> : null}
      {configured && !user?.isAdmin ? <EmptyState title="没有管理员权限" description="当前账户没有管理后台权限。" /> : null}

      {user?.isAdmin ? (
        <>
          <form className="filter-bar" method="get">
            <label>
              搜索
              <input name="q" defaultValue={query} placeholder="用户名、邮箱、提示词或上游任务号" />
            </label>
            <label>
              模型
              <select name="model" defaultValue={model}>
                <option value="">全部</option>
                {models.map((item) => (
                  <option key={item.id} value={item.id}>{item.display_name}</option>
                ))}
              </select>
            </label>
            <label>
              状态
              <select name="status" defaultValue={status}>
                <option value="">全部</option>
                <option value="queued">queued</option>
                <option value="running">running</option>
                <option value="succeeded">succeeded</option>
                <option value="failed">failed</option>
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
            <Link className="icon-button compact-button" href="/admin/usage-logs">重置</Link>
          </form>

          <div className="table-card usage-log-card">
            <div className="table-header">
              <div>
                <h2>使用日志</h2>
                <span>按创建时间倒序，共 {data.total} 条日志</span>
              </div>
              <div className="pagination-controls" aria-label="使用日志分页">
                {currentPage > 1 ? (
                  <Link className="secondary-button compact-button" href={buildUsageLogsPageHref(currentPage - 1, filters)}>
                    上一页
                  </Link>
                ) : (
                  <span className="secondary-button compact-button disabled-control">上一页</span>
                )}
                <span className="page-indicator">
                  {currentPage}/{totalPages}
                </span>
                {currentPage < totalPages ? (
                  <Link className="secondary-button compact-button" href={buildUsageLogsPageHref(currentPage + 1, filters)}>
                    下一页
                  </Link>
                ) : (
                  <span className="secondary-button compact-button disabled-control">下一页</span>
                )}
              </div>
            </div>
            {data.items.length > 0 ? <AdminUsageLogsTable items={data.items} /> : <EmptyState title="暂无日志" description="没有匹配的生成任务。" />}
            <div className="usage-log-footer">
              <span>当前页 {data.items.length} 条 / 共 {data.total} 条</span>
              <strong>消耗费用总计：{formatCnyFromCents(data.totalCostCents)}</strong>
            </div>
          </div>
        </>
      ) : null}
    </AppShell>
  );
}
