"use client";

import { Eye, EyeOff, KeyRound, LogIn, LogOut, Mail, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import type { CurrentUser } from "@/lib/auth";

type AuthPanelProps = {
  configured: boolean;
  user: CurrentUser | null;
  variant?: "compact" | "full";
  initialMode?: AuthMode;
  postLoginPath?: string;
};

type AuthMode = "sign-in" | "sign-up";

const ICP_BLOCK_MESSAGE =
  "登录请求被云厂商备案拦截，未到达应用服务。请检查当前访问域名/IP 是否已完成并接入阿里云 ICP 备案。";

function parseNonJsonAuthError(text: string, status: number) {
  const normalizedText = text.toLowerCase();

  if (
    normalizedText.includes("non-compliance icp filing") ||
    normalizedText.includes("beian-block") ||
    normalizedText.includes("aliyun.com/beian")
  ) {
    return ICP_BLOCK_MESSAGE;
  }

  if (normalizedText.includes("<html") || normalizedText.includes("<!doctype html")) {
    return `登录接口返回了网页内容，而不是 JSON。请检查部署域名、Nginx 反向代理和 /api/auth 路由。`;
  }

  return text || `Request failed with status ${status}`;
}

export function AuthPanel({ configured, user, variant = "compact", initialMode = "sign-in", postLoginPath = "/generate" }: AuthPanelProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function parseAuthResponse(response: Response) {
    const contentType = response.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      return response.json();
    }

    const text = await response.text();
    return { error: parseNonJsonAuthError(text, response.status) };
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!configured) {
      setMessage("请先配置数据库环境变量。");
      return;
    }

    setIsBusy(true);
    setMessage("");

    try {
      const endpoint = mode === "sign-up" ? "/api/auth/sign-up" : "/api/auth/sign-in";
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          displayName: mode === "sign-up" ? displayName : undefined
        })
      });
      const data = await parseAuthResponse(response);

      if (!response.ok) {
        throw new Error(data.error ?? "认证操作失败。");
      }

      router.push(postLoginPath);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "认证操作失败。");
    } finally {
      setIsBusy(false);
    }
  }

  async function signOut() {
    setIsBusy(true);
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin" });
    router.refresh();
    setIsBusy(false);
  }

  if (user) {
    return (
      <div className="auth-card compact account-chip">
        <div>
          <p className="eyebrow">当前账号</p>
          <p className="auth-email">{user.email}</p>
        </div>
        <button className="icon-button" type="button" onClick={signOut} disabled={isBusy} aria-label="退出登录" title="退出登录">
          <LogOut size={18} aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div className="auth-card compact auth-entry" aria-label="账号入口">
        <Link className="secondary-button compact-button" href="/login">
          登录
        </Link>
        <Link className="primary-button compact-button" href="/register">
          注册
        </Link>
      </div>
    );
  }

  return (
    <form className="auth-card full" onSubmit={submitAuth}>
      <div className="auth-tabs" role="tablist" aria-label="认证方式">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "sign-in"}
          className={mode === "sign-in" ? "active" : ""}
          onClick={() => {
            setMode("sign-in");
            setMessage("");
          }}
        >
          登录
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "sign-up"}
          className={mode === "sign-up" ? "active" : ""}
          onClick={() => {
            setMode("sign-up");
            setMessage("");
          }}
        >
          注册
        </button>
      </div>

      {mode === "sign-up" ? (
        <label className="auth-field" htmlFor="display-name">
          昵称
          <input
            id="display-name"
            type="text"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="创作者昵称"
            autoComplete="name"
            maxLength={40}
          />
        </label>
      ) : null}

      <label className="auth-field" htmlFor="email">
        邮箱
      </label>
      <div className="input-with-icon">
        <Mail size={18} aria-hidden="true" />
        <input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@example.com"
          autoComplete="email"
          required
        />
      </div>

      <label className="auth-field" htmlFor="password">
        密码
      </label>
      <div className="input-with-icon password-input">
        <KeyRound size={18} aria-hidden="true" />
        <input
          id="password"
          type={showPassword ? "text" : "password"}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={mode === "sign-up" ? "至少 6 位密码" : "输入密码"}
          autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
          minLength={6}
          required
        />
        <button
          className="password-toggle"
          type="button"
          onClick={() => setShowPassword((value) => !value)}
          aria-label={showPassword ? "隐藏密码" : "显示密码"}
        >
          {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>

      <button className="primary-button" type="submit" disabled={isBusy}>
        {mode === "sign-up" ? <UserPlus size={18} aria-hidden="true" /> : <LogIn size={18} aria-hidden="true" />}
        {isBusy ? "处理中" : mode === "sign-up" ? "创建账号" : "登录"}
      </button>

      {!configured ? <p className="form-message error">缺少数据库配置。</p> : null}
      {message ? (
        <p className="form-message" role="status">
          {message}
        </p>
      ) : null}
    </form>
  );
}
