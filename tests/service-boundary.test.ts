import { describe, expect, it } from "vitest";

import { getPostLoginPath, getServiceBoundaryDecision, getServiceHomePath, normalizeAuraArtService } from "@/lib/service-boundary";

describe("service boundary", () => {
  it("normalizes unknown service values to the user service", () => {
    expect(normalizeAuraArtService("user")).toBe("user");
    expect(normalizeAuraArtService("admin")).toBe("admin");
    expect(normalizeAuraArtService("")).toBe("user");
    expect(normalizeAuraArtService("all")).toBe("user");
    expect(normalizeAuraArtService("unknown")).toBe("user");
  });

  it("keeps user service away from admin surfaces", () => {
    expect(getServiceBoundaryDecision("user", "/admin/users")).toEqual({ action: "not-found" });
    expect(getServiceBoundaryDecision("user", "/api/admin/users")).toEqual({ action: "not-found" });
    expect(getServiceBoundaryDecision("user", "/generate")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("user", "/edit")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("user", "/apps")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("user", "/api/generations")).toEqual({ action: "allow" });
  });

  it("keeps admin service away from user surfaces", () => {
    expect(getServiceBoundaryDecision("admin", "/")).toEqual({ action: "redirect", destination: "/admin/users" });
    expect(getServiceBoundaryDecision("admin", "/create")).toEqual({ action: "redirect", destination: "/admin/users" });
    expect(getServiceBoundaryDecision("admin", "/register")).toEqual({ action: "redirect", destination: "/admin/users" });
    expect(getServiceBoundaryDecision("admin", "/api/generations")).toEqual({ action: "not-found" });
    expect(getServiceBoundaryDecision("admin", "/api/auth/sign-up")).toEqual({ action: "not-found" });
    expect(getServiceBoundaryDecision("admin", "/admin/users")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("admin", "/api/admin/users")).toEqual({ action: "allow" });
  });

  it("allows shared auth and private asset APIs in both services", () => {
    expect(getServiceBoundaryDecision("user", "/login")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("admin", "/login")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("admin", "/api/auth/sign-in")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("user", "/api/prompt-templates/id/cover")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("user", "/api/application-examples/id/cover")).toEqual({ action: "allow" });
    expect(getServiceBoundaryDecision("admin", "/api/assets/id")).toEqual({ action: "allow" });
  });

  it("provides service-specific home and login targets", () => {
    expect(getServiceHomePath("user")).toBe("/");
    expect(getServiceHomePath("admin")).toBe("/admin/users");
    expect(getPostLoginPath("user")).toBe("/generate");
    expect(getPostLoginPath("admin")).toBe("/admin/users");
  });
});
