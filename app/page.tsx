import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Download, ImagePlus, Images, ShieldCheck, Sparkles, Wand2, WalletCards } from "lucide-react";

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

const workflowSteps = [
  {
    title: "选任务",
    description: "先按电商、头像、海报、产品精修等目的开始，不让用户先理解模型参数。",
    icon: Images
  },
  {
    title: "给素材和描述",
    description: "上传图片或输入一句中文需求，系统给出可直接使用的预设提示词。",
    icon: ImagePlus
  },
  {
    title: "生成后继续改",
    description: "结果旁保留继续改图、下载、做同款、高清导出等下一步动作。",
    icon: Wand2
  }
];

const caseStudies = [
  {
    before: "/brand/sample-product.png",
    after: "/brand/sample-edit.png",
    title: "产品精修",
    prompt: "把普通商品图改成高级玻璃台面海报，保留主体形状，背景更干净。",
    href: "/edit?intent=retouch"
  },
  {
    before: "/brand/sample-city.png",
    after: "/brand/sample-story.png",
    title: "海报封面",
    prompt: "生成适合社媒封面的电影感主视觉，留出标题区域，画面有故事感。",
    href: "/generate?intent=poster"
  },
  {
    before: "/brand/sample-story.png",
    after: "/brand/sample-city.png",
    title: "风格转换",
    prompt: "把插画氛围改成未来城市质感，增强光影和空间层次。",
    href: "/edit?intent=style"
  }
];

const scenarioEntrances = [
  ["电商设计", "主图、详情页素材、促销视觉", "/generate?intent=ecommerce-design"],
  ["平面设计", "海报、封面、品牌物料", "/generate?intent=graphic-design"],
  ["商品替换", "保留场景、替换商品主体", "/edit?intent=product-replace"],
  ["产品精修", "去杂物、补光、材质提升", "/edit?intent=retouch"],
  ["标志设计", "品牌符号、字标、图形标", "/generate?intent=logo"],
  ["风格转换", "保持构图，替换视觉风格", "/edit?intent=style"],
  ["背景转换", "换白底、换场景、保留主体", "/edit?intent=background"],
  ["应用案例", "从案例复制提示词再改", "/templates"]
];

const trustItems = [
  {
    title: "先体验，后登录",
    description: "用户可先配置任务、查看价格和预设，真正生成或保存时再登录。",
    icon: BadgeCheck
  },
  {
    title: "失败自动退款",
    description: "生成失败会退回余额，扣费、退款和调账都进入流水。",
    icon: WalletCards
  },
  {
    title: "素材边界清楚",
    description: "上传图片只用于本次编辑和作品保存，用户可在作品库管理结果。",
    icon: ShieldCheck
  }
];

const pricingRows = [
  ["免费体验", "可查看任务预设、填写提示词、理解费用", "适合首次判断工具是否匹配"],
  ["标准生成", "按模型、清晰度、张数透明扣费", "适合日常图片生成和轻量编辑"],
  ["高清交付", "4K、批量、去水印、商用交付说明", "适合电商、自媒体和设计交付"]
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

      <section className="home-section feature-band" aria-label="三步创作流程">
        <div className="section-heading">
          <p className="eyebrow">3-Step Flow</p>
          <h2>不用先学参数，先完成一张能用的图</h2>
          <p>把功能按用户目的组织，降低首次生成的心理成本。</p>
        </div>
        <div className="feature-grid ux-step-grid">
          {workflowSteps.map((item, index) => {
            const Icon = item.icon;

            return (
              <article className="feature-card ux-step-card" key={item.title}>
                <span className="step-index">0{index + 1}</span>
                <span className="feature-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="home-section proof-section" aria-label="生成前后对比">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">Before / After</p>
            <h2>首屏之后直接看效果，不看空泛卖点</h2>
          </div>
          <Link className="secondary-button compact-button" href="/generate">
            进入图片生成
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="before-after-grid">
          {caseStudies.map((item) => (
            <article className="before-after-card" key={item.title}>
              <Link className="comparison-link" href={item.href}>
                <div className="comparison-images">
                  <figure>
                    <Image src={item.before} alt={`${item.title} 原图示例`} width={520} height={520} sizes="(max-width: 720px) 50vw, 25vw" />
                    <figcaption>原图</figcaption>
                  </figure>
                  <figure>
                    <Image src={item.after} alt={`${item.title} 输出示例`} width={520} height={520} sizes="(max-width: 720px) 50vw, 25vw" />
                    <figcaption>输出</figcaption>
                  </figure>
                </div>
                <div className="comparison-copy">
                  <h3>{item.title}</h3>
                  <p>{item.prompt}</p>
                  <span>
                    做同款
                    <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section scenario-section" aria-label="场景化入口">
        <div className="section-heading">
          <p className="eyebrow">Use Cases</p>
          <h2>按目的开始，而不是按模型开始</h2>
          <p>每个入口进入对应页面后都会带入更贴近场景的提示词和默认比例。</p>
        </div>
        <div className="scenario-grid">
          {scenarioEntrances.map(([title, description, href]) => (
            <Link className="scenario-card" href={href} key={title}>
              <span>{title}</span>
              <p>{description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section trust-pricing-section" aria-label="信任和会员权益">
        <div className="trust-grid">
          {trustItems.map((item) => {
            const Icon = item.icon;

            return (
              <article className="trust-item" key={item.title}>
                <Icon size={20} aria-hidden="true" />
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            );
          })}
        </div>

        <div className="transparent-pricing">
          <div className="section-heading">
            <p className="eyebrow">Transparent Value</p>
            <h2>把付费价值说清楚</h2>
            <p>避免只靠限时折扣，让用户知道每一档权益解决什么问题。</p>
          </div>
          <div className="pricing-rows" role="table" aria-label="会员权益说明">
            {pricingRows.map(([name, value, audience]) => (
              <div className="pricing-row" role="row" key={name}>
                <strong>{name}</strong>
                <span>{value}</span>
                <em>{audience}</em>
              </div>
            ))}
          </div>
          <div className="pricing-actions">
            <Link className="primary-button" href="/wallet">
              <WalletCards size={18} aria-hidden="true" />
              查看充值和权益
            </Link>
            <Link className="secondary-button" href="/library">
              <Download size={18} aria-hidden="true" />
              管理已生成作品
            </Link>
          </div>
        </div>
      </section>

      <section className="home-section prompt-strip" aria-label="应用案例入口">
        <p className="eyebrow">Inspiration Library</p>
        <div className="prompt-strip-list">
          <Link href="/templates">从应用案例选择案例</Link>
          <Link href="/generate?intent=ecommerce-design">快速生成商品图</Link>
          <Link href="/edit?intent=retouch">上传图片继续精修</Link>
        </div>
      </section>
    </main>
  );
}
