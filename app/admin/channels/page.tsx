import { AppShell } from "@/components/app-shell";
import { AdminChannelsTable } from "@/components/admin-channels-table";
import { EmptyState } from "@/components/empty-state";
import { listGenerationChannels } from "@/lib/db/models";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

export default async function AdminChannelsPage() {
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  const channels = configured && user?.isAdmin ? await listGenerationChannels() : [];

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="workspace-header">
        <div>
          <h1>渠道管理</h1>
          <p>配置文生图接口地址、图片编辑接口地址、APIKey 和渠道启停状态。</p>
        </div>
      </div>

      {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以管理渠道。`} /> : null}
      {configured && !user?.isAdmin ? <EmptyState title="没有管理员权限" description="当前账户没有管理后台权限。" /> : null}
      {user?.isAdmin ? <AdminChannelsTable channels={channels} /> : null}
    </AppShell>
  );
}
