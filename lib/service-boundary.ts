export type AuraArtService = "user" | "admin";

export type ServiceBoundaryDecision =
  | { action: "allow" }
  | { action: "redirect"; destination: string }
  | { action: "not-found" };

const USER_PAGE_PREFIXES = ["/register", "/create", "/generate", "/edit", "/apps", "/templates", "/library", "/wallet", "/credits", "/auth"];
const USER_API_PREFIXES = ["/api/auth/sign-up", "/api/generations", "/api/wallet", "/api/payments"];
const ADMIN_PAGE_PREFIXES = ["/admin"];
const ADMIN_API_PREFIXES = ["/api/admin"];
const SHARED_PAGE_PREFIXES = ["/login"];
const SHARED_API_PREFIXES = ["/api/auth/sign-in", "/api/auth/sign-out", "/api/assets", "/api/prompt-templates", "/api/application-examples"];

export function normalizeAuraArtService(value?: string | null): AuraArtService {
  if (value === "admin") {
    return "admin";
  }

  return "user";
}

export function isUserService(service: AuraArtService): boolean {
  return service === "user";
}

export function isAdminService(service: AuraArtService): boolean {
  return service === "admin";
}

export function getServiceHomePath(service: AuraArtService): string {
  return service === "admin" ? "/admin/users" : "/";
}

export function getPostLoginPath(service: AuraArtService): string {
  return service === "admin" ? "/admin/users" : "/generate";
}

export function shouldSkipServiceBoundary(pathname: string): boolean {
  return pathname.startsWith("/_next") || pathname === "/favicon.ico" || /\.[a-zA-Z0-9]+$/.test(pathname);
}

function startsWithAny(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isAdminSurface(pathname: string): boolean {
  return startsWithAny(pathname, ADMIN_PAGE_PREFIXES) || startsWithAny(pathname, ADMIN_API_PREFIXES);
}

function isUserSurface(pathname: string): boolean {
  return pathname === "/" || startsWithAny(pathname, USER_PAGE_PREFIXES) || startsWithAny(pathname, USER_API_PREFIXES);
}

function isSharedSurface(pathname: string): boolean {
  return startsWithAny(pathname, SHARED_PAGE_PREFIXES) || startsWithAny(pathname, SHARED_API_PREFIXES);
}

function isApiSurface(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

export function getServiceBoundaryDecision(service: AuraArtService, pathname: string): ServiceBoundaryDecision {
  if (shouldSkipServiceBoundary(pathname) || isSharedSurface(pathname)) {
    return { action: "allow" };
  }

  if (service === "user") {
    if (isUserSurface(pathname)) {
      return { action: "allow" };
    }

    return { action: "not-found" };
  }

  if (pathname === "/") {
    return { action: "redirect", destination: "/admin/users" };
  }

  if (isAdminSurface(pathname)) {
    return { action: "allow" };
  }

  if (isApiSurface(pathname)) {
    return { action: "not-found" };
  }

  return { action: "redirect", destination: "/admin/users" };
}
