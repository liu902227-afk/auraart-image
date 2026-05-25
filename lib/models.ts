import {
  type AspectRatio,
  type ImageModel,
  type MediaType,
  type OutputFormat,
  type Quality,
  type Resolution
} from "@/lib/schema";
import type { ModelPricing, PriceMatrix, PriceQuality, PriceResolution } from "@/lib/db/types";

export type ModelProvider = "openai" | "banana-rest" | "mock";

export const PRICE_QUALITIES: PriceQuality[] = ["low", "medium", "high"];
export const PRICE_RESOLUTIONS: PriceResolution[] = ["1K", "2K", "4K"];

export type ModelDefinition = {
  id: ImageModel;
  displayName: string;
  modelType: MediaType;
  provider: ModelProvider;
  description: string;
  basePriceCents: number;
  pricing: PriceMatrix;
  editPricing: PriceMatrix;
  defaults: {
    aspectRatio: AspectRatio;
    quality: Quality;
    resolution: Resolution;
    outputFormat: OutputFormat;
    n: 1 | 2 | 3 | 4;
  };
};

export const MODEL_CATALOG: Record<ImageModel, ModelDefinition> = {
  "gpt-image-2": {
    id: "gpt-image-2",
    displayName: "GPT Image 2",
    modelType: "image",
    provider: "openai",
    description: "适合高质量视觉创意、真实世界知识和细节稳定性。",
    basePriceCents: 800,
    pricing: createPricingMatrixFromBase(800),
    editPricing: createPricingMatrixFromBase(800),
    defaults: {
      aspectRatio: "1:1",
      quality: "medium",
      resolution: "1K",
      outputFormat: "png",
      n: 1
    }
  },
  "banana-pro-custom": {
    id: "banana-pro-custom",
    displayName: "Nano Banana Pro",
    modelType: "image",
    provider: "banana-rest",
    description: "通过 AURACloud 接入 nano-banana-pro 图片生成模型。",
    basePriceCents: 1200,
    pricing: createPricingMatrixFromBase(1200),
    editPricing: createPricingMatrixFromBase(1200),
    defaults: {
      aspectRatio: "1:1",
      quality: "high",
      resolution: "1K",
      outputFormat: "png",
      n: 1
    }
  }
};

export function estimatePriceCents(params: {
  model: ImageModel;
  n: number;
  quality?: Quality;
  resolution?: Resolution;
}): number {
  const model = MODEL_CATALOG[params.model];

  if (!model) {
    throw new Error("MODEL_NOT_FOUND");
  }

  return estimatePriceCentsFromBase({
    basePriceCents: model.basePriceCents,
    n: params.n,
    quality: params.quality,
    resolution: params.resolution
  });
}

export function createPricingMatrixFromBase(basePriceCents: number): PriceMatrix {
  return {
    low: {
      "1K": basePriceCents,
      "2K": basePriceCents * 2,
      "4K": basePriceCents * 4
    },
    medium: {
      "1K": Math.ceil(basePriceCents * 1.15),
      "2K": Math.ceil(basePriceCents * 2 * 1.15),
      "4K": Math.ceil(basePriceCents * 4 * 1.15)
    },
    high: {
      "1K": Math.ceil(basePriceCents * 1.35),
      "2K": Math.ceil(basePriceCents * 2 * 1.35),
      "4K": Math.ceil(basePriceCents * 4 * 1.35)
    }
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isPriceMatrix(value: unknown): value is PriceMatrix {
  if (!isRecord(value)) {
    return false;
  }

  return PRICE_QUALITIES.every((quality) => {
    const row = value[quality];

    return isRecord(row) && PRICE_RESOLUTIONS.every((resolution) => typeof row[resolution] === "number");
  });
}

function isLegacyVideoPricePerSecond(value: unknown): value is Record<"480p" | "720p" | "1080p", number> {
  if (!isRecord(value)) {
    return false;
  }

  return ["480p", "720p", "1080p"].every((resolution) => typeof value[resolution] === "number");
}

export function normalizePricingMatrix(value: unknown, fallbackBasePriceCents = 800): PriceMatrix {
  if (isPriceMatrix(value)) {
    return value;
  }

  if (isLegacyVideoPricePerSecond(value)) {
    return {
      low: {
        "1K": value["480p"],
        "2K": value["720p"],
        "4K": value["1080p"]
      },
      medium: {
        "1K": value["480p"],
        "2K": value["720p"],
        "4K": value["1080p"]
      },
      high: {
        "1K": value["480p"],
        "2K": value["720p"],
        "4K": value["1080p"]
      }
    };
  }

  return createPricingMatrixFromBase(fallbackBasePriceCents);
}

export function estimatePriceCentsFromMatrix(params: {
  pricing: PriceMatrix;
  n: number;
  quality: PriceQuality;
  resolution: PriceResolution;
}): number {
  return Math.max(1, params.pricing[params.quality][params.resolution] * params.n);
}

export function getBasePriceCentsForPricing(params: {
  modelType: MediaType;
  pricing: ModelPricing;
}): number {
  return normalizePricingMatrix(params.pricing).medium["1K"];
}

export function estimatePriceCentsFromBase(params: {
  basePriceCents: number;
  n: number;
  quality?: Quality;
  resolution?: Resolution;
}): number {
  const resolutionMultiplier = params.resolution === "4K" ? 4 : params.resolution === "2K" ? 2 : 1;
  const qualityMultiplier = params.quality === "high" ? 1.35 : params.quality === "medium" ? 1.15 : 1;

  return Math.max(1, Math.ceil(params.basePriceCents * params.n * resolutionMultiplier * qualityMultiplier));
}

export function getModelOptions() {
  return Object.values(MODEL_CATALOG);
}
