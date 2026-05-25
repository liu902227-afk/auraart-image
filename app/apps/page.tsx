import Link from "next/link";
import { ArrowRight, Badge, Images, Layers, MoreHorizontal, Palette, PenTool, Repeat2, ShoppingBag, Wand2 } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { getAppData } from "@/lib/page-data";

export const dynamic = "force-dynamic";

const appEntries = [
  {
    title: "电商设计",
    description: "快速生成商品主图、活动视觉和详情页配图。",
    action: "进入图片生成",
    href: "/generate?intent=ecommerce-design",
    icon: ShoppingBag
  },
  {
    title: "平面设计",
    description: "生成海报、社媒封面、品牌物料和活动主视觉。",
    action: "进入图片生成",
    href: "/generate?intent=graphic-design",
    icon: PenTool
  },
  {
    title: "商品替换",
    description: "保留场景和光线，把画面中的商品替换成目标商品。",
    action: "进入图片编辑",
    href: "/edit?intent=product-replace",
    icon: Repeat2
  },
  {
    title: "产品精修",
    description: "去除杂物、增强材质、补光并提升商业质感。",
    action: "进入图片编辑",
    href: "/edit?intent=retouch",
    icon: Wand2
  },
  {
    title: "标志设计",
    description: "生成品牌符号、图形标和简洁视觉方向。",
    action: "进入图片生成",
    href: "/generate?intent=logo",
    icon: Badge
  },
  {
    title: "风格转换",
    description: "保持主体与构图，将图片转换为指定视觉风格。",
    action: "进入图片编辑",
    href: "/edit?intent=style",
    icon: Palette
  },
  {
    title: "背景转换",
    description: "保留主体，将背景替换为白底、场景图或商业环境。",
    action: "进入图片编辑",
    href: "/edit?intent=background",
    icon: Layers
  },
  {
    title: "其他",
    description: "自由描述图片目标，从通用生成流程开始。",
    action: "进入图片生成",
    href: "/generate?intent=other",
    icon: MoreHorizontal
  }
];

export default async function AppsPage() {
  const { configured, authConfigured, user, missingEnv } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });

  return (
    <AppShell configured={configured} authConfigured={authConfigured} user={user}>
      <div className="immersive-workspace apps-workspace">
        {!configured ? <EmptyState title="等待环境配置" description={`缺少 ${missingEnv.join("、") || "后端配置"}，填写后即可打开应用入口。`} /> : null}

        <section className="tool-page-header apps-page-header" aria-labelledby="apps-page-title">
          <div>
            <p className="eyebrow">应用</p>
            <h1 id="apps-page-title">按用途开始，而不是先理解模型</h1>
            <p>选择最接近目标的应用场景，系统会自动带入推荐流程、默认模式和可直接修改的提示词。</p>
          </div>
          <Link className="secondary-button compact-button" href="/templates">
            <Images size={16} aria-hidden="true" />
            查看应用案例
          </Link>
        </section>

        <section className="apps-grid" aria-label="应用入口">
          {appEntries.map((entry) => {
            const Icon = entry.icon;

            return (
              <Link className="app-card" href={entry.href} key={entry.title}>
                <span className="app-card-icon">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span className="app-card-copy">
                  <strong>{entry.title}</strong>
                  <span>{entry.description}</span>
                </span>
                <span className="app-card-action">
                  {entry.action}
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </section>
      </div>
    </AppShell>
  );
}
