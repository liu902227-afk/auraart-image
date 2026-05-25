import { getOptionalEnv } from "@/lib/env";
import { MODEL_CATALOG } from "@/lib/models";
import type { GenerationChannelRow } from "@/lib/db/types";
import type { ImageProvider } from "@/lib/providers/types";
import { BananaRestProvider } from "@/lib/providers/banana-rest";
import { MockImageProvider } from "@/lib/providers/mock";
import { OpenAIImageProvider } from "@/lib/providers/openai";

export function selectImageGenerationChannel(channels: GenerationChannelRow[]): GenerationChannelRow | undefined {
  return channels.find((channel) => channel.is_enabled && Boolean(channel.text_to_image_url))
    ?? channels.find((channel) => channel.is_enabled);
}

export function selectImageEditChannel(channels: GenerationChannelRow[]): GenerationChannelRow | undefined {
  return channels.find((channel) => channel.is_enabled && Boolean(channel.image_edit_url))
    ?? channels.find((channel) => channel.is_enabled);
}

export function getImageProviderForGeneration(params: {
  modelId: string;
  channel: GenerationChannelRow;
}): ImageProvider {
  if (params.channel.text_to_image_url) {
    return getImageProvider(params.channel);
  }

  const providerMode = getOptionalEnv("AURAA_PROVIDER_MODE");

  if (providerMode === "mock") {
    return new MockImageProvider();
  }

  const model = MODEL_CATALOG[params.modelId];
  const provider = model?.provider ?? params.modelId;

  if (provider === "openai") {
    return new OpenAIImageProvider(params.channel.api_key ?? undefined);
  }

  if (provider === "mock") {
    return new MockImageProvider();
  }

  return new BananaRestProvider(undefined, params.channel.api_key ?? undefined);
}

export function getImageProviderForEdit(params: {
  modelId: string;
  channel: GenerationChannelRow;
}): ImageProvider {
  if (params.channel.image_edit_url) {
    return new BananaRestProvider(params.channel.text_to_image_url ?? undefined, params.channel.api_key ?? undefined, params.channel.image_edit_url);
  }

  const providerMode = getOptionalEnv("AURAA_PROVIDER_MODE");

  if (providerMode === "mock") {
    return new MockImageProvider();
  }

  const model = MODEL_CATALOG[params.modelId];
  const provider = model?.provider ?? params.modelId;

  if (provider === "openai") {
    return new OpenAIImageProvider(params.channel.api_key ?? undefined);
  }

  if (provider === "mock") {
    return new MockImageProvider();
  }

  return new BananaRestProvider(undefined, params.channel.api_key ?? undefined);
}

export function getImageProvider(channelOrProvider: GenerationChannelRow | string): ImageProvider {
  const providerMode = getOptionalEnv("AURAA_PROVIDER_MODE");

  if (typeof channelOrProvider !== "string") {
    if (providerMode === "mock" && !channelOrProvider.text_to_image_url) {
      return new MockImageProvider();
    }

    return new BananaRestProvider(channelOrProvider.text_to_image_url ?? undefined, channelOrProvider.api_key ?? undefined, channelOrProvider.image_edit_url ?? undefined);
  }

  if (providerMode === "mock") {
    return new MockImageProvider();
  }

  const model = typeof channelOrProvider === "string" ? MODEL_CATALOG[channelOrProvider] : null;
  const provider = model?.provider ?? channelOrProvider;

  if (provider === "openai") {
    return new OpenAIImageProvider();
  }

  if (provider === "mock") {
    return new MockImageProvider();
  }

  return new BananaRestProvider();
}
