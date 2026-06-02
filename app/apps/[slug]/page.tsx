import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { PromptTemplateLibrary } from "@/components/prompt-template-library";
import { findApplicationBySlug } from "@/lib/db/applications";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

export default async function ApplicationTemplatesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  const application = configured
    ? await findApplicationBySlug(slug, {
        publishedOnly: true,
        includeExamples: true,
        examplesPublishedOnly: true
      })
    : null;

  if (configured && !application) {
    notFound();
  }

  const examples = application?.prompt_examples ?? [];

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="immersive-workspace templates-workspace">
        {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后可以读取应用示例。`} /> : null}

        {application ? (
          <section className="tool-page-header apps-page-header" aria-labelledby="application-page-title">
            <div>
              <p className="eyebrow">{application.mode === "edit" ? "图片编辑应用" : "图像生成应用"}</p>
              <h1 id="application-page-title">{application.name}</h1>
              <p>{application.description}</p>
            </div>
            <Link className="secondary-button compact-button" href="/apps">
              <ArrowLeft size={16} aria-hidden="true" />
              返回全部应用
            </Link>
          </section>
        ) : null}

        {configured && !user ? <EmptyState title="请先登录" description="登录后可以浏览应用下的应用示例，并把 Prompt 套用到对应工作台。" /> : null}

        {user && application ? (
          <section className="page-section immersive-section template-master-section">
            {examples.length > 0 ? (
              <PromptTemplateLibrary templates={examples} source="application-example" useMode={application.mode} />
            ) : (
              <EmptyState title="暂无可用示例" description="该应用还没有发布应用示例，请稍后再查看。" />
            )}
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
