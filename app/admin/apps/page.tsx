import { AdminApplicationsTable } from "@/components/admin-applications-table";
import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { listApplications } from "@/lib/db/applications";
import type { Application } from "@/lib/db/types";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

export default async function AdminApplicationsPage() {
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  let applications: Application[] = [];

  if (configured && user?.isAdmin) {
    applications = await listApplications({ includeExamples: true });
  }

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="workspace-header">
        <div>
          <h1>应用管理</h1>
          <p>维护用户端“全部应用”的应用入口、上下架状态和每个应用下的应用示例。</p>
        </div>
      </div>

      {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以管理应用。`} /> : null}
      {configured && !user?.isAdmin ? <EmptyState title="没有管理员权限" description="当前账户没有管理后台权限。" /> : null}
      {user?.isAdmin ? <AdminApplicationsTable applications={applications} /> : null}
    </AppShell>
  );
}
