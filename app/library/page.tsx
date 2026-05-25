import Image from "next/image";
import Link from "next/link";
import { Images, LogIn, Sparkles } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { GenerationGrid } from "@/components/generation-grid";
import { MAX_SAVED_WORKS } from "@/lib/generation-limits";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

const showcaseImages = [
  { src: "/brand/sample-city.png", alt: "未来城市示例图" },
  { src: "/brand/sample-product.png", alt: "商业海报示例图" },
  { src: "/brand/sample-story.png", alt: "故事插画示例图" }
];

export default async function LibraryPage() {
  const { configured, authConfigured, user, savedWorkCount, jobs, missingEnv } = await getAppData({
    jobLimit: MAX_SAVED_WORKS,
    ledgerLimit: 0,
    excludeFailedJobs: true,
    mediaType: "image"
  });

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="immersive-workspace library-workspace">
        <section className="workspace-hero library-workspace-hero" aria-label="AuraArt 作品库">
          <div className="workspace-hero-copy">
            <p className="eyebrow">Inspiration Library</p>
            <h1>作品库</h1>
            <p className="workspace-hero-kicker">灵感归档</p>
            <p className="workspace-hero-subtitle">把每一次图片生成沉淀为可预览、可下载、可继续管理的私有视觉资产。</p>
            <div className="workspace-hero-actions">
              <Link className="primary-button large" href="/generate">
                <Sparkles size={18} aria-hidden="true" />
                继续创作
              </Link>
              {!user ? (
                <Link className="secondary-button large" href="/login">
                  <LogIn size={18} aria-hidden="true" />
                  登录查看作品
                </Link>
              ) : null}
            </div>
          </div>

          <div className="library-showcase" aria-hidden="true">
            {showcaseImages.map((item) => (
              <div className="library-showcase-card" key={item.src}>
                <Image src={item.src} alt={item.alt} width={520} height={520} sizes="(max-width: 980px) 30vw, 180px" />
              </div>
            ))}
          </div>

          <div className="workspace-hero-metrics" aria-label="作品库状态">
            <div className="hero-metric-card">
              <Images size={18} aria-hidden="true" />
              <span>已保存图片</span>
              <strong>
                {savedWorkCount}/{MAX_SAVED_WORKS}
              </strong>
            </div>
          </div>
        </section>

        {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，配置后作品库会读取私有资产。`} /> : null}
        {configured && !user ? <EmptyState title="请先登录" description="登录后可查看自己的历史图片作品。" /> : null}

        {user ? (
          <section className="page-section immersive-section">
            <div className="section-heading split-heading">
              <div>
                <p className="eyebrow">Saved Images</p>
                <h2>全部图片</h2>
                <p>所有图片作品都会进入作品库，可预览、下载和删除。</p>
              </div>
              <div className="library-heading-actions">
                <div className="library-count-chip">
                  <Images size={16} aria-hidden="true" />
                  {savedWorkCount}/{MAX_SAVED_WORKS}
                </div>
              </div>
            </div>
            <GenerationGrid jobs={jobs} allowDelete />
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
