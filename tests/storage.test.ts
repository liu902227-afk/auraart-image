import path from "node:path";

import { describe, expect, it } from "vitest";

import { attachSignedUrls, getPromptTemplateCoverStoragePath, getThumbnailStoragePath, resolveStoragePath } from "@/lib/storage";
import type { GenerationJob } from "@/lib/db/types";

describe("local storage helpers", () => {
  it("keeps resolved storage paths inside the configured root", () => {
    const root = path.resolve(process.cwd(), "tmp-storage-root");
    const filePath = resolveStoragePath("user-1/job-1/1.png", root);

    expect(filePath).toBe(path.join(root, "user-1", "job-1", "1.png"));
    expect(() => resolveStoragePath("../secret.txt", root)).toThrow("INVALID_STORAGE_PATH");
  });

  it("returns protected asset URLs for generation jobs", () => {
    const jobs: GenerationJob[] = [
      {
        id: "job-1",
        user_id: "user-1",
        model_id: "gpt-image-2",
        media_type: "image",
        prompt: "prompt",
        params: {},
        status: "succeeded",
        estimated_cost_cents: 800,
        provider_job_id: null,
        error_message: null,
        created_at: "2026-05-18T08:00:00Z",
        updated_at: "2026-05-18T08:00:00Z",
        completed_at: "2026-05-18T08:00:00Z",
        generation_assets: [
          {
            id: "asset-1",
            job_id: "job-1",
            user_id: "user-1",
            storage_path: "user-1/job-1/1.png",
            mime_type: "image/png",
            media_type: "image",
            width: 1024,
            height: 1024,
            prompt: "prompt",
            created_at: "2026-05-18T08:00:00Z"
          }
        ]
      }
    ];

    expect(attachSignedUrls(jobs)[0].generation_assets?.[0].signed_url).toBe("/api/assets/asset-1");
    expect(attachSignedUrls(jobs)[0].generation_assets?.[0].thumbnail_url).toBe("/api/assets/asset-1?variant=thumbnail");
  });

  it("deduplicates repeated asset records that point at the same stored file", () => {
    const jobs: GenerationJob[] = [
      {
        id: "job-1",
        user_id: "user-1",
        model_id: "gpt-image-2",
        media_type: "image",
        prompt: "prompt",
        params: {},
        status: "succeeded",
        estimated_cost_cents: 800,
        provider_job_id: null,
        error_message: null,
        created_at: "2026-05-18T08:00:00Z",
        updated_at: "2026-05-18T08:00:00Z",
        completed_at: "2026-05-18T08:00:00Z",
        generation_assets: [
          {
            id: "asset-1",
            job_id: "job-1",
            user_id: "user-1",
            storage_path: "user-1/job-1/1.png",
            mime_type: "image/png",
            media_type: "image",
            width: 1024,
            height: 1024,
            prompt: "prompt",
            created_at: "2026-05-18T08:00:00Z"
          },
          {
            id: "asset-duplicate",
            job_id: "job-1",
            user_id: "user-1",
            storage_path: "user-1/job-1/1.png",
            mime_type: "image/png",
            media_type: "image",
            width: 1024,
            height: 1024,
            prompt: "prompt",
            created_at: "2026-05-18T08:00:01Z"
          }
        ]
      }
    ];

    const assets = attachSignedUrls(jobs)[0].generation_assets;

    expect(assets).toHaveLength(1);
    expect(assets?.[0].id).toBe("asset-1");
  });

  it("keeps prompt template cover paths inside local storage", () => {
    const root = path.resolve(process.cwd(), "tmp-template-cover-root");
    const storagePath = getPromptTemplateCoverStoragePath("template-1", "image/webp");

    expect(storagePath).toBe("prompt-templates/template-1/cover.webp");
    expect(resolveStoragePath(storagePath, root)).toBe(path.join(root, "prompt-templates", "template-1", "cover.webp"));
    expect(() => resolveStoragePath("../../secret.png", root)).toThrow("INVALID_STORAGE_PATH");
  });

  it("derives webp thumbnail storage paths next to originals", () => {
    expect(getThumbnailStoragePath("user-1/job-1/1.png")).toBe("user-1/job-1/thumbnails/1.webp");
    expect(getThumbnailStoragePath("prompt-templates/template-1/cover.jpg")).toBe("prompt-templates/template-1/thumbnails/cover.webp");
  });
});
