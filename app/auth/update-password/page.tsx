import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { Logo } from "@/components/logo";

export const dynamic = "force-dynamic";

export default function UpdatePasswordPage() {
  return (
    <main className="auth-page">
      <header className="home-header">
        <Link href="/" aria-label="AuraArt 首页">
          <Logo />
        </Link>
      </header>
      <section className="auth-page-panel">
        <EmptyState title="密码重置暂未开放" description="请使用注册邮箱和密码登录，或联系管理员处理账户访问问题。" />
        <Link className="primary-button large" href="/login">
          返回登录
        </Link>
      </section>
    </main>
  );
}
