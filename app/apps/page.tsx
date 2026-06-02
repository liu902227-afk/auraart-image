import Link from "next/link";
import { ArrowRight, Badge, Images, Layers, MoreHorizontal, Palette, PenTool, Repeat2, ShoppingBag, Sparkles, Wand2 } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { listApplications } from "@/lib/db/applications";
import type { Application } from "@/lib/db/types";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

const iconMap = {
  ShoppingBag,
  PenTool,
  Repeat2,
  Wand2,
  Badge,
  Palette,
  Layers,
  MoreHorizontal,
  Sparkles
};

function getApplicationIcon(iconKey: string) {
  return iconMap[iconKey as keyof typeof iconMap] ?? Sparkles;
}

function actionLabel(application: Application) {
  return application.mode === "edit" ? "查看编辑示例" : "查看生成示例";
}

export default async function AppsPage() {
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  const applications = configured ? await listApplications({ publishedOnly: true }) : [];

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="immersive-workspace apps-workspace">
        {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，填写后即可打开应用入口。`} /> : null}

        <section className="tool-page-header apps-page-header" aria-labelledby="apps-page-title">
          <div>
            <p className="eyebrow">应用</p>
            <h1 id="apps-page-title">按用途开始，而不是先理解模型</h1>
            <p>选择最接近目标的应用场景，查看该应用下的优秀示例，并把合适的 Prompt 套用到对应工作台。</p>
          </div>
          <Link className="secondary-button compact-button" href="/templates">
            <Images size={16} aria-hidden="true" />
            查看全部示例
          </Link>
        </section>

        {applications.length > 0 ? (
          <section className="apps-grid" aria-label="应用入口">
            {applications.map((application) => {
              const Icon = getApplicationIcon(application.icon_key);

              return (
                <Link className="app-card" href={`/apps/${application.slug}`} key={application.id}>
                  <span className="app-card-icon">
                    <Icon size={22} aria-hidden="true" />
                  </span>
                  <span className="app-card-copy">
                    <strong>{application.name}</strong>
                    <span>{application.description}</span>
                  </span>
                  <span className="app-card-action">
                    {actionLabel(application)}
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </section>
        ) : configured ? (
          <EmptyState title="暂无可用应用" description="请联系管理员在应用管理中发布应用。" />
        ) : null}
      </div>
    </AppShell>
  );
}
