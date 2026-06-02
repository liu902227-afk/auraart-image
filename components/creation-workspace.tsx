import Link from "next/link";
import { LogIn, Sparkles } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { GenerationForm } from "@/components/generation-form";
import { GenerationGrid } from "@/components/generation-grid";
import { findPublishedApplicationPromptExampleById } from "@/lib/db/application-prompt-examples";
import { getLatestSuccessfulGenerationJobWithAssetByUser } from "@/lib/db/generations";
import { listGenerationModels } from "@/lib/db/models";
import { findPublishedPromptTemplateById } from "@/lib/db/prompt-templates";
import { MAX_SAVED_WORKS } from "@/lib/generation-limits";
import { getAppData } from "@/lib/page-data";
import { attachSignedUrls } from "@/lib/storage";

type CreationWorkspaceMode = "generate" | "edit";

type CreationWorkspaceProps = {
  mode: CreationWorkspaceMode;
  searchParams?: Promise<{
    templateId?: string | string[];
    applicationExampleId?: string | string[];
    prompt?: string | string[];
    intent?: string | string[];
    jobId?: string | string[];
    assetId?: string | string[];
  }>;
};

const pageCopy: Record<CreationWorkspaceMode, { eyebrow: string; title: string; description: string }> = {
  generate: {
    eyebrow: "图片生成",
    title: "输入描述，直接生成图片",
    description: "专注文生图流程。选择应用场景、填写提示词，然后按需展开比例、清晰度和张数等高级设置。"
  },
  edit: {
    eyebrow: "图片编辑",
    title: "上传图片，描述要怎么改",
    description: "专注图片编辑流程。先上传素材，再说明换背景、精修、风格转换或商品替换需求。"
  }
};

function firstParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function safePromptParam(value?: string) {
  if (!value) {
    return undefined;
  }

  const decoded = value.trim();
  return decoded.length >= 3 && decoded.length <= 1000 ? decoded : undefined;
}

export async function CreationWorkspace({ mode, searchParams }: CreationWorkspaceProps) {
  const resolvedSearchParams = await searchParams;
  const templateId = firstParam(resolvedSearchParams?.templateId);
  const applicationExampleId = firstParam(resolvedSearchParams?.applicationExampleId);
  const promptParam = safePromptParam(firstParam(resolvedSearchParams?.prompt));
  const intent = firstParam(resolvedSearchParams?.intent);
  const { configured, authConfigured, user, savedWorkCount, jobs, missingEnv } = await getAppData({
    jobLimit: 0,
    ledgerLimit: 0,
    mediaType: "image"
  });
  const [models, latestSuccessfulJob, selectedPromptSource] = configured
    ? await Promise.all([
        listGenerationModels({ enabledOnly: true, modelType: "image" }),
        user ? getLatestSuccessfulGenerationJobWithAssetByUser(user.id, mode) : Promise.resolve(null),
        user && applicationExampleId
          ? findPublishedApplicationPromptExampleById(applicationExampleId)
          : user && templateId
            ? findPublishedPromptTemplateById(templateId)
            : Promise.resolve(null)
      ])
    : [[], null, null];
  const [latestSuccessfulJobWithUrls] = latestSuccessfulJob ? attachSignedUrls([latestSuccessfulJob]) : [null];
  const copy = pageCopy[mode];
  const isToolPage = mode === "generate" || mode === "edit";

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user} variant={isToolPage ? "generation-tool" : undefined}>
      <div className={isToolPage ? "immersive-workspace create-workspace tool-workspace image-generator-workspace" : "immersive-workspace create-workspace tool-workspace"}>
        {!isToolPage ? (
          <section className="tool-page-header" aria-labelledby={`${mode}-page-title`}>
            <div>
              <p className="eyebrow">{copy.eyebrow}</p>
              <h1 id={`${mode}-page-title`}>{copy.title}</h1>
              <p>{copy.description}</p>
            </div>
            <Link className="secondary-button compact-button" href="/apps">
              查看应用入口
            </Link>
          </section>
        ) : null}

        {!configured ? (
          <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，填写后即可开始生成。`} />
        ) : null}

        {configured && !user && !isToolPage ? (
          <section className="studio-access-banner" aria-label="登录后开始创作">
            <div>
              <p className="eyebrow">先体验流程</p>
              <h2>先填写需求，生成和保存时再登录</h2>
              <p>你可以先选择场景、调整提示词和查看预估费用；提交生成时会进入登录流程，登录后自动启用余额、扣费和作品库。</p>
            </div>
            <Link className="primary-button" href="/login">
              <LogIn size={18} aria-hidden="true" />
              登录并保存作品
            </Link>
          </section>
        ) : null}

        {configured && user && models.length === 0 ? <EmptyState title="暂无可用模型" description="请联系管理员在模型管理中启用模型并绑定可用渠道。" /> : null}

        <section id="studio-composer" className="workspace-content-anchor">
          <GenerationForm
            disabled={!configured || models.length === 0}
            requiresLogin={!user}
            models={models}
            savedWorkCount={savedWorkCount}
            initialPrompt={selectedPromptSource?.prompt ?? promptParam ?? (intent ? undefined : latestSuccessfulJob?.prompt)}
            initialIntent={intent}
            lockedMode={mode}
            recentJobs={latestSuccessfulJobWithUrls ? [latestSuccessfulJobWithUrls] : []}
          />
        </section>

        {!isToolPage ? (
        <section className="page-section immersive-section">
          <div className="section-heading split-heading">
            <div>
              <p className="eyebrow">作品流</p>
              <h2>最近作品</h2>
              <p>生成或编辑完成后，结果会自动进入作品库，方便继续改图、下载和管理。</p>
            </div>
            <div className="library-count-chip">
              <Sparkles size={16} aria-hidden="true" />
              {savedWorkCount}/{MAX_SAVED_WORKS}
            </div>
          </div>
          <GenerationGrid jobs={jobs} />
        </section>
        ) : null}
      </div>
    </AppShell>
  );
}
