import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { PromptTemplateLibrary } from "@/components/prompt-template-library";
import { listPromptTemplates } from "@/lib/db/prompt-templates";
import type { PromptTemplate } from "@/lib/db/types";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  let templates: PromptTemplate[] = [];

  if (configured && user) {
    templates = await listPromptTemplates({ publishedOnly: true });
  }

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="immersive-workspace templates-workspace">
        {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以读取应用案例。`} /> : null}
        {configured && !user ? <EmptyState title="请先登录" description="登录后可以浏览应用案例，并把案例 Prompt 套用到图片生成页。" /> : null}

        {user ? (
          <section className="page-section immersive-section template-master-section">
            <h1 className="sr-only">应用案例</h1>
            {templates.length > 0 ? <PromptTemplateLibrary templates={templates} /> : <EmptyState title="暂无可用应用案例" description="请联系管理员在前台 Prompt 管理中发布案例。" />}
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
