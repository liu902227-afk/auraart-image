import { AdminPromptTemplatesTable } from "@/components/admin-prompt-templates-table";
import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { listPromptTemplates } from "@/lib/db/prompt-templates";
import type { PromptTemplate } from "@/lib/db/types";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

export default async function AdminPromptTemplatesPage() {
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  let templates: PromptTemplate[] = [];

  if (configured && user?.isAdmin) {
    templates = await listPromptTemplates();
  }

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="workspace-header">
        <div>
          <h1>前台 Prompt 管理</h1>
          <p>上传模板库封面图，维护分类、风格标签和可直接套用的大师级 Prompt。</p>
        </div>
      </div>

      {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以管理前台 Prompt。`} /> : null}
      {configured && !user?.isAdmin ? <EmptyState title="没有管理员权限" description="当前账户没有管理后台权限。" /> : null}
      {user?.isAdmin ? <AdminPromptTemplatesTable templates={templates} /> : null}
    </AppShell>
  );
}
