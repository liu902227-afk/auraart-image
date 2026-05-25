import { AppShell } from "@/components/app-shell";
import { AdminUsersTable } from "@/components/admin-users-table";
import { EmptyState } from "@/components/empty-state";
import { getAppData } from "@/lib/page-data";
import { listAdminUsers } from "@/lib/db/users";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminUsersPage({ searchParams }: PageProps) {
  const params = (await searchParams) ?? {};
  const query = firstParam(params.q) ?? "";
  const page = Math.max(1, Number(firstParam(params.page) ?? 1));
  const limit = 30;
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  const data = configured && user?.isAdmin ? await listAdminUsers({ query, limit, offset: (page - 1) * limit }) : { items: [], total: 0 };

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="workspace-header">
        <div>
          <h1>用户管理</h1>
          <p>搜索用户、查看角色，并进行手动调账；角色只能在数据库中修改。</p>
        </div>
      </div>

      {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以管理用户。`} /> : null}
      {configured && !user?.isAdmin ? <EmptyState title="没有管理员权限" description="当前账户没有管理后台权限。" /> : null}

      {user?.isAdmin ? (
        <>
          <form className="filter-bar" method="get">
            <label>
              搜索
              <input name="q" defaultValue={query} placeholder="邮箱或昵称" />
            </label>
            <button className="secondary-button" type="submit">筛选</button>
          </form>
          {data.items.length > 0 ? <AdminUsersTable users={data.items} /> : <EmptyState title="暂无用户" description="没有匹配的用户。" />}
          <p className="table-summary">共 {data.total} 个用户</p>
        </>
      ) : null}
    </AppShell>
  );
}
