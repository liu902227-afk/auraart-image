"use client";

import { Activity, BookOpen, Cpu, CreditCard, Grid2X2, ImageIcon, Library, Router, Shield, Sparkles, Users, WalletCards, Wand2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/components/logo";
import type { CurrentUser } from "@/lib/auth";
import { getServiceHomePath, type AuraArtService } from "@/lib/service-boundary";

type NavItem = {
  href: string;
  label: string;
  icon: typeof Sparkles;
};

const links: NavItem[] = [
  { href: "/edit", label: "图片编辑", icon: Wand2 },
  { href: "/generate", label: "图像生成", icon: Sparkles },
  { href: "/templates", label: "优秀示例", icon: BookOpen },
  { href: "/apps", label: "全部应用", icon: Grid2X2 },
  { href: "/library", label: "作品库", icon: Library },
  { href: "/wallet", label: "余额充值", icon: WalletCards }
];

const mobileLinks: NavItem[] = [
  { href: "/generate", label: "生成", icon: Sparkles },
  { href: "/edit", label: "编辑", icon: Wand2 },
  { href: "/apps", label: "应用", icon: Grid2X2 },
  { href: "/library", label: "作品", icon: Library },
  { href: "/wallet", label: "充值", icon: WalletCards }
];

const adminLinks: NavItem[] = [
  { href: "/admin/users", label: "用户管理", icon: Users },
  { href: "/admin/recharge-orders", label: "充值订单", icon: CreditCard },
  { href: "/admin/usage-logs", label: "使用日志", icon: Activity },
  { href: "/admin/apps", label: "应用管理", icon: Grid2X2 },
  { href: "/admin/prompt-templates", label: "优秀示例管理", icon: BookOpen },
  { href: "/admin/models", label: "模型管理", icon: Cpu },
  { href: "/admin/channels", label: "渠道管理", icon: Router }
];

function NavItems({ items, compact = false }: { items: NavItem[]; compact?: boolean }) {
  const pathname = usePathname();

  return (
    <>
      {items.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link key={item.href} href={item.href} className={active ? "nav-link active" : "nav-link"} aria-current={active ? "page" : undefined}>
            <Icon size={compact ? 20 : 18} aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}

export function Navigation({ service = "user" }: { user: CurrentUser | null; service?: AuraArtService }) {
  const navLinks = service === "admin" ? adminLinks : links;
  const mobileNavLinks = service === "admin" ? adminLinks : mobileLinks;
  const homePath = getServiceHomePath(service);

  return (
    <>
      <aside className="side-nav">
        <Link href={homePath} className="brand-link" aria-label="AuraArt 首页">
          <Logo />
        </Link>
        <nav aria-label="主导航">
          <NavItems items={navLinks} />
        </nav>
        {service === "admin" ? (
          <div className="admin-nav-note">
            <Shield size={18} aria-hidden="true" />
            <span>管理后台</span>
          </div>
        ) : null}
        <div className="side-nav-footer">
          <ImageIcon size={18} aria-hidden="true" />
          <span>多模型图像工作台</span>
        </div>
      </aside>

      <header className="mobile-shell-header">
        <Link href={homePath} className="brand-link" aria-label="AuraArt 首页">
          <Logo />
        </Link>
        {service === "user" ? (
          <Link href="/wallet" className="mobile-recharge-link" aria-label="打开余额充值">
            <CreditCard size={18} aria-hidden="true" />
            <span>充值</span>
          </Link>
        ) : null}
      </header>

      <nav className="mobile-bottom-nav" aria-label="移动端主导航">
        <NavItems items={mobileNavLinks} compact />
      </nav>
    </>
  );
}
