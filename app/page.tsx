import Image from "next/image";
import Link from "next/link";
import { ImagePlus, Sparkles } from "lucide-react";

import { AuthPanel } from "@/components/auth-panel";
import { Logo } from "@/components/logo";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

const heroTasks = [
  { label: "电商设计", href: "/generate?intent=ecommerce-design" },
  { label: "产品精修", href: "/edit?intent=retouch" },
  { label: "小红书封面", href: "/generate?intent=xiaohongshu" },
  { label: "背景转换", href: "/edit?intent=background" }
];

export default async function HomePage() {
  const { authConfigured, user } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });

  return (
    <main className="home-page immersive-home ux-home">
      <header className="home-header home-header-floating">
        <Link href="/" className="brand-link" aria-label="AuraArt 首页">
          <Logo />
        </Link>
        <nav className="home-nav" aria-label="首页导航">
          <Link href="/generate">图片生成</Link>
          <Link href="/edit">图片编辑</Link>
          <Link href="/apps">应用</Link>
          <Link href="/templates">应用案例</Link>
          <Link href="/library">作品库</Link>
          <Link href="/wallet">会员权益</Link>
        </nav>
        <AuthPanel configured={authConfigured} user={user} />
      </header>

      <section className="home-hero immersive-hero ux-hero" aria-label="AuraArt AI 图片工作台">
        <div className="hero-media" aria-hidden="true">
          <Image src="/brand/hero-canvas.png" alt="" fill priority sizes="100vw" />
        </div>
        <div className="hero-scrim" aria-hidden="true" />

        <div className="hero-copy ux-hero-copy">
          <p className="eyebrow">AI Image Workflow</p>
          <h1>AuraArt</h1>
          <p className="hero-kicker">用一句中文，完成图片生成和编辑</p>
          <p className="hero-subtitle">面向电商、自媒体和设计小白：先选任务，再上传素材或输入描述，结果直接继续改图、下载和归档。</p>

          <form className="hero-quick-start" action="/generate" aria-label="快速开始创作">
            <Link className="hero-upload-link" href="/edit" aria-label="进入图片编辑上传素材">
              <ImagePlus size={20} aria-hidden="true" />
              <span>上传素材</span>
            </Link>
            <label className="hero-prompt-field" htmlFor="home-prompt">
              <span>想做什么图</span>
              <input
                id="home-prompt"
                name="prompt"
                type="text"
                placeholder="例如：把产品图改成高级护肤品海报，白色背景，柔和补光"
                maxLength={220}
              />
            </label>
            <button className="primary-button large hero-submit-button" type="submit">
              <Sparkles size={18} aria-hidden="true" />
              开始生成
            </button>
          </form>

          <div className="hero-task-row" aria-label="常用任务">
            {heroTasks.map((task) => (
              <Link href={task.href} key={task.label}>
                {task.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

    </main>
  );
}
