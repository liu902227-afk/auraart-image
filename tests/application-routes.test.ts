import { describe, expect, it, vi, beforeEach } from "vitest";

const authMocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn()
}));

const applicationDbMocks = vi.hoisted(() => ({
  createApplication: vi.fn(),
  deleteApplication: vi.fn(),
  listApplications: vi.fn(),
  updateApplication: vi.fn()
}));

const applicationExampleDbMocks = vi.hoisted(() => ({
  listApplicationPromptExamples: vi.fn()
}));

const storageMocks = vi.hoisted(() => ({
  deleteStoredApplicationPromptExampleCover: vi.fn()
}));

vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/db/applications", () => applicationDbMocks);
vi.mock("@/lib/db/application-prompt-examples", () => applicationExampleDbMocks);
vi.mock("@/lib/storage", () => storageMocks);

import { DELETE as DELETE_ADMIN_APP, PATCH as PATCH_ADMIN_APP } from "@/app/api/admin/apps/[id]/route";
import { GET as GET_ADMIN_APPS, POST as POST_ADMIN_APPS } from "@/app/api/admin/apps/route";

const application = {
  id: "app-1",
  name: "Demo App",
  slug: "demo-app",
  description: "Demo application entry",
  icon_key: "Sparkles",
  mode: "generate",
  sort_order: 10,
  is_published: true,
  created_by_admin_id: "admin-1",
  updated_by_admin_id: "admin-1",
  created_at: "2026-06-02T00:00:00Z",
  updated_at: "2026-06-02T00:00:00Z"
};

describe("admin application routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks non-admin users from application management", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "user-1", email: "user@example.com", isAdmin: false });

    const response = await GET_ADMIN_APPS();

    expect(response.status).toBe(403);
    expect(applicationDbMocks.listApplications).not.toHaveBeenCalled();
  });

  it("creates applications for admins", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "admin-1", email: "admin@example.com", isAdmin: true });
    applicationDbMocks.createApplication.mockResolvedValue(application);

    const response = await POST_ADMIN_APPS(new Request("https://aura.example/api/admin/apps", {
      method: "POST",
      body: JSON.stringify({
        name: "Demo App",
        slug: "Demo-App",
        description: "Demo application entry",
        iconKey: "Sparkles",
        mode: "generate",
        sortOrder: "10",
        isPublished: "true"
      })
    }));

    expect(response.status).toBe(200);
    expect(applicationDbMocks.createApplication).toHaveBeenCalledWith(expect.objectContaining({
      adminId: "admin-1",
      slug: "demo-app",
      sortOrder: 10,
      isPublished: true
    }));
  });

  it("updates applications for admins", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "admin-1", email: "admin@example.com", isAdmin: true });
    applicationDbMocks.updateApplication.mockResolvedValue({ ...application, mode: "edit" });

    const response = await PATCH_ADMIN_APP(new Request("https://aura.example/api/admin/apps/app-1", {
      method: "PATCH",
      body: JSON.stringify({
        name: "Demo App",
        slug: "demo-app",
        description: "Demo application entry",
        iconKey: "Sparkles",
        mode: "edit",
        sortOrder: "20",
        isPublished: "false"
      })
    }), {
      params: Promise.resolve({ id: "app-1" })
    });

    expect(response.status).toBe(200);
    expect(applicationDbMocks.updateApplication).toHaveBeenCalledWith(expect.objectContaining({
      id: "app-1",
      adminId: "admin-1",
      mode: "edit",
      sortOrder: 20,
      isPublished: false
    }));
  });

  it("deletes application example covers before deleting the application", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "admin-1", email: "admin@example.com", isAdmin: true });
    applicationExampleDbMocks.listApplicationPromptExamples.mockResolvedValue([
      { cover_storage_path: "application-examples/app-1/a.png" },
      { cover_storage_path: "application-examples/app-1/b.png" }
    ]);
    applicationDbMocks.deleteApplication.mockResolvedValue(application);

    const response = await DELETE_ADMIN_APP(new Request("https://aura.example/api/admin/apps/app-1", {
      method: "DELETE"
    }), {
      params: Promise.resolve({ id: "app-1" })
    });

    expect(response.status).toBe(200);
    expect(applicationExampleDbMocks.listApplicationPromptExamples).toHaveBeenCalledWith({ applicationId: "app-1" });
    expect(storageMocks.deleteStoredApplicationPromptExampleCover).toHaveBeenCalledTimes(2);
    expect(applicationDbMocks.deleteApplication).toHaveBeenCalledWith({ id: "app-1", adminId: "admin-1" });
  });
});
