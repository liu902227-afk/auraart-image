import { AppShell } from "@/components/app-shell";
import { AdminModelsTable } from "@/components/admin-models-table";
import { EmptyState } from "@/components/empty-state";
import { listGenerationChannels, listGenerationModels } from "@/lib/db/models";
import type { GenerationChannelRow, GenerationModelRow } from "@/lib/db/types";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

export default async function AdminModelsPage() {
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  let models: GenerationModelRow[] = [];
  let channels: GenerationChannelRow[] = [];

  if (configured && user?.isAdmin) {
    [models, channels] = await Promise.all([listGenerationModels(), listGenerationChannels()]);
  }

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="workspace-header">
        <div>
          <h1>模型管理</h1>
          <p>配置用户展示名称、接口模型名称、价格，并为同一个模型绑定一个或多个渠道。</p>
        </div>
      </div>

      {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以管理模型。`} /> : null}
      {configured && !user?.isAdmin ? <EmptyState title="没有管理员权限" description="当前账户没有管理后台权限。" /> : null}
      {user?.isAdmin ? <AdminModelsTable models={models} channels={channels} /> : null}
    </AppShell>
  );
}
