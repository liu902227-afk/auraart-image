import path from "node:path";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PromptTemplate } from "@/lib/db/types";

const authMocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn()
}));

const templateDbMocks = vi.hoisted(() => ({
  createPromptTemplate: vi.fn(),
  deletePromptTemplate: vi.fn(),
  findPromptTemplateById: vi.fn(),
  listPromptTemplates: vi.fn(),
  updatePromptTemplate: vi.fn()
}));

vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/db/prompt-templates", () => templateDbMocks);

import { GET as GET_ADMIN_TEMPLATES, POST as POST_ADMIN_TEMPLATES } from "@/app/api/admin/prompt-templates/route";
import { GET as GET_TEMPLATE_COVER } from "@/app/api/prompt-templates/[id]/cover/route";

const originalStorageDir = process.env.LOCAL_STORAGE_DIR;
let tempStorageRoot = "";

function baseTemplate(overrides: Partial<PromptTemplate> = {}): PromptTemplate {
  return {
    id: "template-1",
    title: "商业海报",
    category: "商业",
    style_label: "高级感",
    tags: ["产品"],
    prompt: "高端护肤品广告海报，黑色玻璃台面，柔和边光",
    cover_storage_path: "prompt-template-route/template-1/cover.png",
    cover_mime_type: "image/png",
    sort_order: 0,
    is_published: true,
    created_by_admin_id: "admin-1",
    updated_by_admin_id: "admin-1",
    created_at: "2026-05-20T00:00:00Z",
    updated_at: "2026-05-20T00:00:00Z",
    cover_url: "/api/prompt-templates/template-1/cover",
    ...overrides
  };
}

describe("prompt template routes", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    tempStorageRoot = path.join(tmpdir(), `auraart-template-test-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    process.env.LOCAL_STORAGE_DIR = tempStorageRoot;
  });

  afterEach(async () => {
    if (originalStorageDir === undefined) {
      delete process.env.LOCAL_STORAGE_DIR;
    } else {
      process.env.LOCAL_STORAGE_DIR = originalStorageDir;
    }

    await rm(tempStorageRoot, { recursive: true, force: true });
  });

  it("blocks non-admin users from admin template management", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "user-1", email: "user@example.com", isAdmin: false });

    const response = await GET_ADMIN_TEMPLATES();

    expect(response.status).toBe(403);
    expect(templateDbMocks.listPromptTemplates).not.toHaveBeenCalled();
  });

  it("requires a cover when creating prompt templates", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "admin-1", email: "admin@example.com", isAdmin: true });
    const formData = new FormData();

    formData.set("title", "商业海报");
    formData.set("category", "商业");
    formData.set("styleLabel", "高级感");
    formData.set("prompt", "高端护肤品广告海报，黑色玻璃台面，柔和边光");
    formData.set("sortOrder", "0");
    formData.set("isPublished", "true");

    const response = await POST_ADMIN_TEMPLATES(new Request("https://aura.example/api/admin/prompt-templates", {
      method: "POST",
      body: formData
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "请上传模板封面图。" });
    expect(templateDbMocks.createPromptTemplate).not.toHaveBeenCalled();
  });

  it("rejects unsupported cover uploads at the API boundary", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "admin-1", email: "admin@example.com", isAdmin: true });
    const formData = new FormData();

    formData.set("title", "商业海报");
    formData.set("category", "商业");
    formData.set("styleLabel", "高级感");
    formData.set("prompt", "高端护肤品广告海报，黑色玻璃台面，柔和边光");
    formData.set("sortOrder", "0");
    formData.set("isPublished", "true");
    formData.set("cover", new File(["plain text"], "cover.txt", { type: "text/plain" }));

    const response = await POST_ADMIN_TEMPLATES({
      formData: async () => formData
    } as Request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "模板封面仅支持 PNG、JPEG 或 WebP。" });
    expect(templateDbMocks.createPromptTemplate).not.toHaveBeenCalled();
  });

  it("serves published template covers to logged-in users", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "user-1", email: "user@example.com", isAdmin: false });
    templateDbMocks.findPromptTemplateById.mockResolvedValue(baseTemplate());
    const storagePath = path.join(tempStorageRoot, "prompt-template-route", "template-1");

    await mkdir(storagePath, { recursive: true });
    await writeFile(path.join(storagePath, "cover.png"), new Uint8Array([1, 2, 3]));

    const response = await GET_TEMPLATE_COVER(new Request("https://aura.example/api/prompt-templates/template-1/cover"), {
      params: Promise.resolve({ id: "template-1" })
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    await expect(response.arrayBuffer()).resolves.toHaveProperty("byteLength", 3);
  });

  it("hides unpublished template covers from regular users", async () => {
    authMocks.getCurrentUser.mockResolvedValue({ id: "user-1", email: "user@example.com", isAdmin: false });
    templateDbMocks.findPromptTemplateById.mockResolvedValue(baseTemplate({ is_published: false }));

    const response = await GET_TEMPLATE_COVER(new Request("https://aura.example/api/prompt-templates/template-1/cover"), {
      params: Promise.resolve({ id: "template-1" })
    });

    expect(response.status).toBe(404);
  });
});
