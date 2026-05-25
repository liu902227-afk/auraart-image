import type { ReactNode } from "react";

import { AuthPanel } from "@/components/auth-panel";
import { Navigation } from "@/components/nav";
import type { CurrentUser } from "@/lib/auth";
import { getAuraArtService } from "@/lib/env";
import { getPostLoginPath, isAdminService } from "@/lib/service-boundary";

type AppShellProps = {
  configured: boolean;
  authConfigured?: boolean;
  user: CurrentUser | null;
  children: ReactNode;
  variant?: "generation-tool";
};

export function AppShell({ configured, authConfigured = configured, user, children, variant }: AppShellProps) {
  const service = getAuraArtService();
  const isAdminShell = isAdminService(service);
  const shellClassName = [isAdminShell ? "app-shell admin-shell" : "app-shell", variant === "generation-tool" ? "generation-tool-shell" : ""].filter(Boolean).join(" ");

  return (
    <div className={shellClassName}>
      <Navigation user={user} service={service} />
      <main className="app-main">
        <div className="top-bar">
          <div>
            <p className="eyebrow">AuraArt Studio</p>
          </div>
          <AuthPanel configured={authConfigured} user={user} postLoginPath={getPostLoginPath(service)} />
        </div>
        {children}
      </main>
    </div>
  );
}
