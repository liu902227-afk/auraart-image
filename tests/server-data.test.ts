import { beforeEach, describe, expect, it, vi } from "vitest";

const findGenerationModelMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db/models", () => ({
  findGenerationModel: findGenerationModelMock
}));

import { getEnabledModel } from "@/lib/server-data";
import type { GenerationModelRow } from "@/lib/db/types";

const baseModel: GenerationModelRow = {
  id: "model-1",
  display_name: "Model 1",
  api_model_name: "model-api",
  model_type: "image",
  price_cents: 100,
  pricing: {
    low: { "1K": 100, "2K": 200, "4K": 400 },
    medium: { "1K": 120, "2K": 240, "4K": 480 },
    high: { "1K": 150, "2K": 300, "4K": 600 }
  },
  edit_pricing: {
    low: { "1K": 100, "2K": 200, "4K": 400 },
    medium: { "1K": 120, "2K": 240, "4K": 480 },
    high: { "1K": 150, "2K": 300, "4K": 600 }
  },
  defaults: {},
  is_enabled: true,
  created_at: "2026-05-21T00:00:00Z",
  channels: [
    {
      id: "channel-1",
      display_name: "Channel 1",
      text_to_image_url: null,
      image_edit_url: null,
      text_to_video_url: null,
      image_to_video_url: null,
      api_key: null,
      is_enabled: true,
      created_at: "2026-05-21T00:00:00Z"
    }
  ]
};

describe("getEnabledModel", () => {
  beforeEach(() => {
    findGenerationModelMock.mockReset();
  });

  it("returns models matching the expected type", async () => {
    findGenerationModelMock.mockResolvedValue({ ...baseModel, model_type: "image" });

    await expect(getEnabledModel("model-1", "image")).resolves.toMatchObject({ model_type: "image" });
  });

  it("rejects models that do not match the expected type", async () => {
    findGenerationModelMock.mockResolvedValue({ ...baseModel, model_type: "video" });

    await expect(getEnabledModel("model-1", "image")).rejects.toThrow("MODEL_TYPE_MISMATCH");
  });
});
