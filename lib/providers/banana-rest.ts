import { z } from "zod";

import { getOptionalEnv, getRequiredEnv } from "@/lib/env";
import type { AspectRatio, EditImageInput, GenerateImageInput, OutputFormat, Resolution } from "@/lib/schema";
import type { GenerateImageResult, ImageProvider } from "@/lib/providers/types";

const GPT_IMAGE_SIZE_MAP: Record<Resolution, Record<AspectRatio, string>> = {
  "1K": {
    "1:1": "1024x1024",
    "16:9": "1536x1024",
    "9:16": "1024x1536",
    "4:3": "1536x1024",
    "3:4": "1024x1536"
  },
  "2K": {
    "1:1": "2048x2048",
    "16:9": "2048x1152",
    "9:16": "1024x1536",
    "4:3": "1536x1024",
    "3:4": "1024x1536"
  },
  "4K": {
    "1:1": "2048x2048",
    "16:9": "3840x2160",
    "9:16": "2160x3840",
    "4:3": "1536x1024",
    "3:4": "1024x1536"
  }
};

const MIME_OUTPUT_FORMAT: Record<OutputFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp"
};

const GENERATION_TIMEOUT_MS = 300_000;
const IMAGE_EDIT_TIMEOUT_MS = 600_000;

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.message.includes("operation was aborted"));
}

function isNanoBananaModel(model: string): boolean {
  return model.toLowerCase().includes("banana");
}

function outputFormatForGptImage(outputFormat: OutputFormat): "png" | "jpeg" {
  return outputFormat === "jpeg" ? "jpeg" : "png";
}

function getImageBytes(image: EditImageInput["images"][number]): Uint8Array {
  if (image.bytes) {
    return image.bytes;
  }

  if (image.b64Json) {
    return Buffer.from(image.b64Json, "base64");
  }

  throw new Error("IMAGE_EDIT_SOURCE_REQUIRED");
}

function getImageBase64(image: EditImageInput["images"][number]): string {
  if (image.b64Json) {
    return image.b64Json;
  }

  return Buffer.from(getImageBytes(image)).toString("base64");
}

function getImageDataUrl(image: EditImageInput["images"][number]): string {
  return `data:${image.mimeType};base64,${getImageBase64(image)}`;
}

function getImagePayload(images: EditImageInput["images"]): string | string[] {
  const dataUrls = images.map(getImageDataUrl);
  return dataUrls.length === 1 ? dataUrls[0] : dataUrls;
}

function getImageBase64Payload(images: EditImageInput["images"]): string[] {
  return images.map(getImageBase64);
}

function buildGenerationRequestBody(input: GenerateImageInput): Record<string, unknown> {
  if (isNanoBananaModel(input.model)) {
    if (input.n !== 1) {
      throw new Error("BANANA_PRO_SINGLE_IMAGE_ONLY");
    }

    return {
      model: input.model,
      prompt: input.prompt,
      n: 1,
      size: input.resolution ?? "1K",
      aspect_ratio: input.aspectRatio,
      quality: input.quality ?? "medium",
      output_format: MIME_OUTPUT_FORMAT[input.outputFormat]
    };
  }

  return {
    model: input.model,
    prompt: input.prompt,
    n: input.n,
    size: GPT_IMAGE_SIZE_MAP[input.resolution ?? "1K"][input.aspectRatio],
    quality: input.quality ?? "medium",
    background: "opaque",
    output_format: outputFormatForGptImage(input.outputFormat)
  };
}

function buildEditRequestBody(input: EditImageInput): Record<string, unknown> {
  if (input.images.length === 0) {
    throw new Error("IMAGE_EDIT_SOURCE_REQUIRED");
  }

  const image = getImagePayload(input.images);

  if (isNanoBananaModel(input.model)) {
    if (input.n !== 1) {
      throw new Error("BANANA_PRO_SINGLE_IMAGE_ONLY");
    }

    return {
      model: input.model,
      prompt: input.prompt,
      image_base64s: getImageBase64Payload(input.images),
      n: 1,
      size: input.resolution ?? "1K",
      aspect_ratio: input.aspectRatio
    };
  }

  return {
    model: input.model,
    prompt: input.prompt,
    image,
    n: input.n,
    size: GPT_IMAGE_SIZE_MAP[input.resolution ?? "1K"][input.aspectRatio],
    quality: input.quality ?? "medium",
    background: "opaque",
    output_format: outputFormatForGptImage(input.outputFormat)
  };
}

function buildNanoBananaEditFallbackBody(input: EditImageInput): Record<string, unknown> {
  return {
    model: input.model,
    prompt: input.prompt,
    image: getImagePayload(input.images),
    n: 1,
    size: input.resolution ?? "1K",
    aspect_ratio: input.aspectRatio
  };
}

function isRecognizableInputImageError(detail: string): boolean {
  return detail.includes("model_price_error") && detail.includes("recognizable input image");
}

const providerImageSchema = z.object({
  url: z.string().url().optional(),
  b64_json: z.string().optional(),
  mime_type: z.string().default("image/png"),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional()
}).refine((value) => Boolean(value.url || value.b64_json), "Provider image did not include url or base64 data.");

const bananaResponseSchema = z.object({
  id: z.string().optional(),
  created: z.number().optional(),
  status: z.string().optional(),
  description: z.string().optional(),
  data: z.array(providerImageSchema).optional(),
  images: z.array(providerImageSchema).optional()
}).refine((value) => ((value.data?.length ?? 0) + (value.images?.length ?? 0)) > 0, "Provider did not return image data.");

function defaultTextToImageUrl() {
  const explicitUrl = getOptionalEnv("AURAA_BANANA_TEXT_TO_IMAGE_URL");

  if (explicitUrl) {
    return explicitUrl;
  }

  return `${getRequiredEnv("AURAA_BANANA_BASE_URL").replace(/\/$/, "")}/v1/images/generations`;
}

function defaultImageEditUrl() {
  const explicitUrl = getOptionalEnv("AURAA_BANANA_IMAGE_EDIT_URL");

  if (explicitUrl) {
    return explicitUrl;
  }

  return `${getRequiredEnv("AURAA_BANANA_BASE_URL").replace(/\/$/, "")}/v1/images/edits`;
}

export class BananaRestProvider implements ImageProvider {
  constructor(
    private readonly textToImageUrl: string | undefined = undefined,
    private readonly apiKey = getRequiredEnv("AURAA_BANANA_API_KEY"),
    private readonly imageEditUrl: string | undefined = undefined
  ) {}

  async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
    if (isNanoBananaModel(input.model) && input.n > 1) {
      const results: GenerateImageResult[] = [];

      for (let index = 0; index < input.n; index += 1) {
        results.push(await this.generate({ ...input, n: 1 }));
      }

      const providerJobIds = results.map((result) => result.providerJobId).filter(Boolean);
      const descriptions = results.map((result) => result.description).filter(Boolean);

      return {
        providerJobId: providerJobIds.length > 0 ? providerJobIds.join(",") : undefined,
        description: descriptions.length > 0 ? descriptions.join("\n") : undefined,
        images: results.flatMap((result) => result.images).slice(0, input.n)
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), GENERATION_TIMEOUT_MS);

    try {
      const response = await fetch(this.textToImageUrl ?? defaultTextToImageUrl(), {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(buildGenerationRequestBody(input))
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`Banana Pro gateway failed with ${response.status}: ${detail.slice(0, 300)}`);
      }

      const parsed = bananaResponseSchema.parse(await response.json());
      const images = parsed.images && parsed.images.length > 0 ? parsed.images : parsed.data ?? [];

      return {
        providerJobId: parsed.id,
        description: parsed.description,
        images: images.map((image) => ({
          url: image.url,
          b64Json: image.b64_json,
          mimeType: image.mime_type,
          width: image.width,
          height: image.height
        }))
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async edit(input: EditImageInput): Promise<GenerateImageResult> {
    if (isNanoBananaModel(input.model) && input.n > 1) {
      const results: GenerateImageResult[] = [];

      for (let index = 0; index < input.n; index += 1) {
        results.push(await this.edit({ ...input, n: 1 }));
      }

      const providerJobIds = results.map((result) => result.providerJobId).filter(Boolean);
      const descriptions = results.map((result) => result.description).filter(Boolean);

      return {
        providerJobId: providerJobIds.length > 0 ? providerJobIds.join(",") : undefined,
        description: descriptions.length > 0 ? descriptions.join("\n") : undefined,
        images: results.flatMap((result) => result.images).slice(0, input.n)
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), IMAGE_EDIT_TIMEOUT_MS);
    const imageEditUrl = this.imageEditUrl ?? defaultImageEditUrl();
    const primaryBody = buildEditRequestBody(input);

    try {
      console.info(`[image-edit] forwarding ${input.model} request to ${imageEditUrl}`);
      let response = await fetch(imageEditUrl, {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(primaryBody)
      });

      if (!response.ok) {
        if (response.status === 413) {
          throw new Error("IMAGE_EDIT_GATEWAY_UPLOAD_TOO_LARGE");
        }

        const detail = await response.text();

        if (isNanoBananaModel(input.model) && isRecognizableInputImageError(detail)) {
          console.warn("[image-edit] nano-banana-pro did not recognize image_base64s input; retrying with image data URL payload");
          response = await fetch(imageEditUrl, {
            method: "POST",
            signal: controller.signal,
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify(buildNanoBananaEditFallbackBody(input))
          });

          if (response.ok) {
            const parsed = bananaResponseSchema.parse(await response.json());
            const images = parsed.images && parsed.images.length > 0 ? parsed.images : parsed.data ?? [];

            return {
              providerJobId: parsed.id,
              description: parsed.description,
              images: images.map((image) => ({
                url: image.url,
                b64Json: image.b64_json,
                mimeType: image.mime_type,
                width: image.width,
                height: image.height
              }))
            };
          }

          if (response.status === 413) {
            throw new Error("IMAGE_EDIT_GATEWAY_UPLOAD_TOO_LARGE");
          }

          const fallbackDetail = await response.text();
          throw new Error(`Image edit gateway failed with ${response.status}: ${fallbackDetail.slice(0, 300)}`);
        }

        throw new Error(`Image edit gateway failed with ${response.status}: ${detail.slice(0, 300)}`);
      }

      const parsed = bananaResponseSchema.parse(await response.json());
      const images = parsed.images && parsed.images.length > 0 ? parsed.images : parsed.data ?? [];

      return {
        providerJobId: parsed.id,
        description: parsed.description,
        images: images.map((image) => ({
          url: image.url,
          b64Json: image.b64_json,
          mimeType: image.mime_type,
          width: image.width,
          height: image.height
        }))
      };
    } catch (error) {
      if (isAbortError(error)) {
        throw new Error("IMAGE_EDIT_GATEWAY_TIMEOUT");
      }

      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}
