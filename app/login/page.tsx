import Link from "next/link";

import { AuthPanel } from "@/components/auth-panel";
import { Logo } from "@/components/logo";
import { getAuraArtService } from "@/lib/env";
import { getAppData } from "@/lib/page-data";
import { getPostLoginPath } from "@/lib/service-boundary";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const { authConfigured, user } = await getAppData({ jobLimit: 0, ledgerLimit: 0 });
  const service = getAuraArtService();

  return (
    <main className="auth-page">
      <header className="home-header">
        <Link href="/" aria-label="AuraArt 首页">
          <Logo />
        </Link>
      </header>
      <section className="auth-page-panel">
        <AuthPanel configured={authConfigured} user={user} variant="full" postLoginPath={getPostLoginPath(service)} />
      </section>
    </main>
  );
}
