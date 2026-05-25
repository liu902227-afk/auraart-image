import OpenAI, { toFile } from "openai";

import { getRequiredEnv } from "@/lib/env";
import type { AspectRatio, EditImageInput, GenerateImageInput, Resolution } from "@/lib/schema";
import type { GenerateImageResult, ImageProvider } from "@/lib/providers/types";

const SIZE_MAP: Record<Resolution, Record<AspectRatio, string>> = {
  "1K": {
    "1:1": "1024x1024",
    "16:9": "1536x864",
    "9:16": "864x1536",
    "4:3": "1344x1008",
    "3:4": "1008x1344"
  },
  "2K": {
    "1:1": "2048x2048",
    "16:9": "2048x1152",
    "9:16": "1152x2048",
    "4:3": "2048x1536",
    "3:4": "1536x2048"
  },
  "4K": {
    "1:1": "2048x2048",
    "16:9": "3840x2160",
    "9:16": "2160x3840",
    "4:3": "3072x2304",
    "3:4": "2304x3072"
  }
};

function getImageBytes(image: EditImageInput["images"][number]): Buffer {
  if (image.bytes) {
    return Buffer.from(image.bytes);
  }

  if (image.b64Json) {
    return Buffer.from(image.b64Json, "base64");
  }

  throw new Error("IMAGE_EDIT_SOURCE_REQUIRED");
}

export class OpenAIImageProvider implements ImageProvider {
  private readonly client: OpenAI;

  constructor(apiKey = getRequiredEnv("OPENAI_API_KEY"), baseURL?: string) {
    this.client = new OpenAI({ apiKey, baseURL });
  }

  async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
    const model = input.model === "gpt-image-2-pro" ? "gpt-image-2" : input.model;
    const response = await this.client.images.generate({
      model,
      prompt: input.prompt,
      n: input.n,
      size: SIZE_MAP[input.resolution ?? "1K"][input.aspectRatio],
      quality: input.quality ?? "medium",
      output_format: input.outputFormat
    });

    const images = (response.data ?? [])
      .map((image) => ({
        b64Json: image.b64_json,
        mimeType: `image/${input.outputFormat}` as const
      }))
      .filter((image) => Boolean(image.b64Json));

    if (images.length === 0) {
      throw new Error("OpenAI did not return image data.");
    }

    return {
      providerJobId: (response as { id?: string }).id ?? response._request_id ?? undefined,
      images
    };
  }

  async edit(input: EditImageInput): Promise<GenerateImageResult> {
    const model = input.model === "gpt-image-2-pro" ? "gpt-image-2" : input.model;
    const files = await Promise.all(
      input.images.map((image, index) =>
        toFile(getImageBytes(image), image.fileName ?? `image-${index + 1}.${image.mimeType.includes("webp") ? "webp" : image.mimeType.includes("jpeg") || image.mimeType.includes("jpg") ? "jpg" : "png"}`, {
          type: image.mimeType
        })
      )
    );
    const response = await this.client.images.edit({
      model,
      prompt: input.prompt,
      image: files.length === 1 ? files[0] : files,
      n: input.n,
      size: SIZE_MAP[input.resolution ?? "1K"][input.aspectRatio],
      quality: input.quality ?? "medium",
      output_format: input.outputFormat
    });

    const images = (response.data ?? [])
      .map((image) => ({
        b64Json: image.b64_json,
        mimeType: `image/${input.outputFormat}` as const
      }))
      .filter((image) => Boolean(image.b64Json));

    if (images.length === 0) {
      throw new Error("OpenAI did not return edited image data.");
    }

    return {
      providerJobId: (response as { id?: string }).id ?? response._request_id ?? undefined,
      images
    };
  }
}
